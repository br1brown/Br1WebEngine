import type { Request, Response } from 'express';
import { join } from 'node:path';
import { readFile, unlink } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp, { type OverlayOptions } from 'sharp';
import { ContestoSito } from '../../../../site';
import { AppearanceService, siteOverrides, type PaletteTokens } from '../../services/appearance.service';
import { ImgBuilderService } from '../../services/img-builder.service';
import { PreviewCrypto } from '../preview-crypto.server';
import { PreviewBuilder } from '../preview-builder';
import { choiceKey, SystemFont, type FontChoice, type ResolvedFontChoice } from '../../font-system';
import { validateOgFontOverride } from '../font-paths';
import { cacheDir } from '../server-paths';
import { resolveAssetPath } from '../asset-mapping';
import { AssetHandler } from '../asset-handler';
import { fileExists } from '../fs-utils';
import { slugify } from '../../utils/text-fold';
import { backendBlobStillPresent, defaultBlobUrl, defaultBlobUrlRaw, fetchBackendImage } from '../backend-blob';
import { ensureCachedImage } from '../image-cache';
import { contentFingerprint, fileFingerprint } from '../asset-fingerprint';

/** Palette multi-colore del sito: deterministica da config statica, calcolata una sola volta al
 *  load del modulo invece che ad ogni richiesta (anche sui cache-hit). Rispecchia sempre gli
 *  override colore del design system attivo, come il resto del sito — nessuna via neutra separata. */
const sitePalette: PaletteTokens = AppearanceService.computePaletteCached(ContestoSito.config.colorTema, siteOverrides());

/** Sfondo card sul colore brand nudo (`colorTema`, invariato da eventuali override della palette):
 *  il testo overlay ne deriva nero/bianco per il contrasto migliore (resolvePreviewBuilder/buildPill,
 *  via ImgBuilderService.getReadableTextColor), come ogni altro testo su sfondo colorato del sito. */
const cardBgColor = sitePalette.colorTema;

/** Normalizza gli spazi e tronca il testo entro `max` caratteri. */
function normalizeAndTruncate(text: string, max: number): string {
    const normalized = ImgBuilderService.normalizeWhitespace(text).trim();
    if (normalized.length <= max) return normalized;
    if (max <= 1) return normalized.slice(0, max);
    return normalized.slice(0, max - 1).trim() + '…';
}

/** Versione delle anteprime con immagine: entra nella cache key, così un cambio nel modo di comporle
 *  (2: orientamento EXIF applicato; 3: badge misurato sul font davvero disegnato; 4: badge disegnato dal canvas, coi font
 *  registrati dai loro file ed emoji a colori) non riusa le anteprime fatte prima. */
const IMAGE_PREVIEW_VERSION = 4;

/** Nome di file dell'anteprima (`Content-Disposition: inline`): il titolo in forma di indirizzo, o «anteprima». */
function previewFileName(title: string, ext: string): string {
    return `${slugify(title, 60, 'anteprima')}.${ext}`;
}

/** Font non validi già segnalati da `og.testo`, per chiave: un avviso per valore distinto e per
 *  processo, non uno per richiesta og. */
const warnedOgFonts = new Set<string>();

/** Sorgenti immagine (`id` o `blobGuid`) già segnalate come non trovate: una riga di log per sorgente, non una per richiesta di un crawler. */
const warnedMissingSources = new Set<string>();

/** Segnala (una volta per sorgente) un'immagine di anteprima che non si trova: l'og:image della pagina risponde 404. */
function warnMissingSource(ref: PreviewImageRef): void {
    const label = ref.blobGuid ? `blobGuid "${ref.blobGuid}"` : `id "${ref.id}"`;
    if (warnedMissingSources.has(label)) return;
    warnedMissingSources.add(label);
    console.warn(`[og-preview] immagine non trovata (${label}): l'og:image della pagina risponde 404.`);
}

/** Segnala (una volta per valore) un font di `og.testo` che non è fra quelli del gruppo `font` del design system. */
function warnInvalidOgFont(font: FontChoice): void {
    const key = typeof font === 'string' ? font : `${font?.key}`;
    if (warnedOgFonts.has(key)) return;
    warnedOgFonts.add(key);
    console.warn(`[og-preview] og.testo: font "${key}" non valido: non è fra i font del gruppo font del design system (solo quelli sono installati). Uso il font del sito.`);
}

/** Endpoint Social Preview: genera al volo l'immagine Open Graph / Twitter Card. */
export async function ogPreviewHandler(req: Request, res: Response): Promise<void> {
    try {
        const blob = String(req.query['p'] ?? '').trim();
        if (!blob) { res.status(400).send('Missing p'); return; }

        let payload: Record<string, string>;
        try {
            payload = PreviewCrypto.decrypt(blob);
        } catch {
            res.status(403).send('Invalid payload');
            return;
        }

        const title = normalizeAndTruncate(String(payload['title'] ?? ''), 200);
        const subtitle = normalizeAndTruncate(String(payload['subtitle'] ?? ''), 300);
        const id = String(payload['id'] ?? '').trim();
        const blobGuid = String(payload['blobGuid'] ?? '').trim();
        const plain = payload['plain'] === 'true';

        // Fallback al nome app se il titolo è vuoto
        const { appName } = ContestoSito.config;
        const effectiveTitle = title || appName;

        // DesignSystemPreset.og.testo — personalizzazione facoltativa di testo/font SOLO per
        // questa immagine (assente = invariato). Il font restituito è validato prima di fidarsene
        // (uno dei font scritti nel gruppo `font` del design system, `SystemFont` o custom):
        // un valore non valido si ignora, mai un crash — ripiega sul font del sito.
        let ogTitle = effectiveTitle, ogSubtitle = subtitle, font: ResolvedFontChoice = PreviewBuilder.fontPrincipale();
        const transform = ContestoSito.config.aspetto.og.testo;
        if (transform) {
            const result = transform({
                title: effectiveTitle, subtitle,
                font: ContestoSito.config.aspetto.font.principale ?? SystemFont.Liberation,
            });
            ogTitle = result.title;
            ogSubtitle = result.subtitle;
            if (result.font !== undefined) {
                const validated = validateOgFontOverride(result.font);
                if (validated) {
                    font = validated;
                } else {
                    warnInvalidOgFont(result.font);
                }
            }
        }

        // Campi distinti: quale dei due sistemi è in uso emerge da quale è valorizzato (blobGuid
        // vince su entrambi) — stessa forma di OgImageRef in siteBuilder.ts.
        if (id || blobGuid) { await renderPreviewWithImage(res, { id, blobGuid }, ogTitle, ogSubtitle, plain, font, req.ip); return; }
        await renderPreviewText(res, ogTitle, ogSubtitle, font);
    } catch (err) {
        console.error('[Preview Error]:', err);
        // Fallback alla favicon statica in caso di errore
        if (!res.headersSent) {
            try {
                const faviconPath = await resolveAssetPath('favIcon');
                // no-store: un errore transitorio non deve far cachare ai crawler social la favicon
                // come og:image di questa pagina.
                if (faviconPath) { res.setHeader('Cache-Control', 'no-store'); res.sendFile(faviconPath); return; }
            } catch { /* best-effort: si cade sul 500 */ }
            res.status(500).send('Error generating preview');
        }
    }
}

/** Favicon da comporre nell'anteprima, con l'impronta del suo contenuto: entra nella cache key,
 *  così una favicon cambiata rigenera le anteprime invece di servire quelle con l'icona vecchia. */
async function resolveFavicon(): Promise<{ path: string | null; fingerprint: string | null }> {
    const path = await resolveAssetPath('favIcon');
    return { path, fingerprint: path ? await fileFingerprint(path) : null };
}

/** Variante testuale: disegna la card col canvas, nel font del sito o in quello di `og.testo`. PNG di serie; JPEG quando
 *  sostituisce un'anteprima con immagine, perché la pagina ha dichiarato `og:image:type` image/jpeg. */
async function renderPreviewText(res: Response, title: string, subtitle: string, font: ResolvedFontChoice, format: 'png' | 'jpg' = 'png'): Promise<void> {
    const { version } = ContestoSito.config;
    const r = PreviewBuilder.resolvePreviewBuilder({ title, subtitle, bgColor: cardBgColor, font });
    const favicon = await resolveFavicon();

    const keyData = JSON.stringify({ version, layout: PreviewBuilder.LAYOUT_VERSION, ...r, font: choiceKey(font), favicon: favicon.fingerprint });
    const hash = createHash('sha1').update(keyData).digest('hex').slice(0, 16);
    // PNG per bordi netti; JPEG quando la pagina l'ha dichiarato (vedi `format`)
    const cacheKey = `preview_${hash}.${format}`;
    const cacheFile = join(cacheDir, cacheKey);

    await ensureCachedImage(cacheFile, cacheKey, async (tmpFile) => {
        const faviconPath = favicon.path;
        const card = PreviewBuilder.buildPreview({ ...r, hasFavicon: !!faviconPath });
        const images = faviconPath && card.favicon ? [{ data: await readFile(faviconPath), ...card.favicon }] : [];
        const { data, width, height } = await PreviewBuilder.rasterize(card.width, card.height, card.ops, font, images);
        const raster = sharp(data, { raw: { width, height, channels: 4 } });
        await (format === 'jpg' ? raster.jpeg({ quality: 90, mozjpeg: true }) : raster.png({ compressionLevel: 9 })).toFile(tmpFile);
    });
    // Rivalidata con l'ETag, che è la chiave e quindi contiene anche quell'impronta.
    AssetHandler.serveImage(res, cacheFile, cacheKey, previewFileName(title, format));
}

/** Sorgente immagine risolta: un file locale (path su disco) oppure l'indirizzo di un blob del
 *  backend, scaricato solo quando l'anteprima non è già in cache. */
type ImageSource = { kind: 'path'; path: string } | { kind: 'blob'; url: string; rawUrl: string | null };

/** Stessa forma/precedenza di {@link OgImageRef} (siteBuilder.ts), duplicata qui per non
 *  accoppiare il layer server al bundle Angular. */
type PreviewImageRef = { id: string; blobGuid: string };

/** Risolve il riferimento in una sorgente: `blobGuid` è un blob del backend (un contenuto dinamico
 *  porta così la propria immagine senza registrarla a build time), con fallback all'originale solo
 *  sulla convenzione di default. `id` resta l'asset statico. */
async function resolveImageSource(ref: PreviewImageRef): Promise<ImageSource | null> {
    if (ref.blobGuid) {
        const override = ContestoSito.config.configSEO.resolveBlobImageUrl;
        return { kind: 'blob', url: override?.(ref.blobGuid) ?? defaultBlobUrl(ref.blobGuid), rawUrl: override ? null : defaultBlobUrlRaw(ref.blobGuid) };
    }
    const path = await resolveAssetPath(ref.id);
    return path ? { kind: 'path', path } : null;
}

/** Scarica i byte di un blob (`clientIp` va al backend in `x-forwarded-for`); `null` se il backend non li dà. */
async function fetchBlob(source: { url: string; rawUrl: string | null }, clientIp: string | undefined): Promise<Buffer | null> {
    const buffer = (await fetchBackendImage(source.url, clientIp)).buffer;
    if (buffer || !source.rawUrl) return buffer;
    return (await fetchBackendImage(source.rawUrl, clientIp)).buffer;
}

/** Blob sparito fra il controllo dell'anteprima in cache e la sua generazione. */
class BlobNotFound extends Error { }

/** Variante con immagine: sfondo, favicon e badge titolo, nel font del sito o in quello di `og.testo`. */
async function renderPreviewWithImage(
    res: Response, ref: PreviewImageRef, title: string, subtitle: string, plain: boolean, font: ResolvedFontChoice, clientIp: string | undefined,
): Promise<void> {
    const source = await resolveImageSource(ref);
    if (!source) { warnMissingSource(ref); res.status(404).send('Asset not found'); return; }
    // Impronta: del contenuto per un file locale (un'immagine cambiata sotto lo stesso id rigenera
    // l'anteprima), dell'indirizzo per un blob (lo slug non cambia mai contenuto).
    const sourceFingerprint = source.kind === 'path' ? await fileFingerprint(source.path) : contentFingerprint(Buffer.from(source.url));

    // Un asset locale che sharp non rasterizza diventa la card testuale in JPEG: la pagina ha dichiarato
    // un JPEG 1200×630, e il file originale non lo sarebbe. Un'immagine recuperata dal backend è sempre
    // trattata come rasterizzabile (foto caricate via blob storage).
    let isSvg = false;
    if (source.kind === 'path') {
        const filename = source.path.split(/[\\/]/).pop()!;
        isSvg = /\.svg$/i.test(filename);
        if (!isSvg && !AssetHandler.isSharpCompatible(filename)) { await renderPreviewText(res, title, subtitle, font, 'jpg'); return; }
    }

    const normalizedTitle = normalizeAndTruncate(title, 100);
    const normalizedSubtitle = normalizeAndTruncate(subtitle, 150);
    const { version } = ContestoSito.config;
    const favicon = await resolveFavicon();
    // Il font nell'hash: due font diversi per lo stesso titolo non collidono sulla stessa immagine in cache.
    const hash = createHash('sha1').update(JSON.stringify({
        version, layout: IMAGE_PREVIEW_VERSION, ref, source: sourceFingerprint, favicon: favicon.fingerprint,
        title: normalizedTitle, subtitle: normalizedSubtitle, plain, font: choiceKey(font),
    })).digest('hex').slice(0, 16);
    // JPEG per massima compatibilità con le piattaforme social
    const cacheKey = `preview_img_${hash}.jpg`;
    const cacheFile = join(cacheDir, cacheKey);

    // Blob senza anteprima in cache: si scarica qui, fuori dagli slot dei job sharp, e un blob assente è un 404.
    // Con l'anteprima in cache il backend conferma che il blob c'è ancora: uno cancellato non resta in anteprima.
    let blobBuffer: Buffer | null = null;
    if (source.kind === 'blob' && await fileExists(cacheFile)) {
        if (!(await backendBlobStillPresent(source.url, clientIp))) {
            await unlink(cacheFile).catch(() => { /* già tolto */ });
            warnMissingSource(ref); res.status(404).send('Asset not found'); return;
        }
    } else if (source.kind === 'blob') {
        blobBuffer = await fetchBlob(source, clientIp);
        if (!blobBuffer) { warnMissingSource(ref); res.status(404).send('Asset not found'); return; }
    }

    try {
        await ensureCachedImage(cacheFile, cacheKey, async (tmpFile) => {
            const OG_W = 1200, OG_H = 630;
            // SVG: densità alta in input così la rasterizzazione resta nitida a 1200x630. Una foto si
            // ruota secondo l'EXIF prima di comporla, come la mostra il browser.
            const inputOpts = isSvg ? { density: 384 } : { autoOrient: true };
            // L'anteprima può essere sparita dopo il controllo sopra (sweep): il blob si scarica ora.
            if (source.kind === 'blob') blobBuffer ??= await fetchBlob(source, clientIp);
            const sharpSource: string | Buffer | null = source.kind === 'path' ? source.path : blobBuffer;
            if (!sharpSource) throw new BlobNotFound();

            const bgBuffer = await sharp(sharpSource, inputOpts)
                .resize(OG_W, OG_H, { fit: 'cover' })
                .blur(28)
                .webp({ quality: 50 })
                .toBuffer();

            const fgBuffer = await sharp(sharpSource, inputOpts)
                .resize(OG_W, OG_H, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                .png()
                .toBuffer();

            const composites: OverlayOptions[] = [{ input: fgBuffer, left: 0, top: 0 }];

            if (!plain) {
                // Posizionamento del chip nell'angolo in alto a sinistra con safe-margin
                const palette = sitePalette;
                const SAFE_MARGIN = PreviewBuilder.SPACING_LG;
                const iconSize = Math.round(OG_H * 0.26);
                const chipPad = Math.round(iconSize * 0.12);
                const chipSize = iconSize + chipPad * 2;
                const chipLeft = SAFE_MARGIN;
                const chipTop = SAFE_MARGIN;
                const iconLeft = chipLeft + chipPad;
                const iconTop = chipTop + chipPad;
                const faviconPath = favicon.path;
                if (faviconPath) {
                    // Chip arrotondato dietro la favicon per garantire contrasto
                    const chipRadius = Math.round(chipSize * 0.18);
                    const chipSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${chipSize}" height="${chipSize}"><rect width="${chipSize}" height="${chipSize}" rx="${chipRadius}" ry="${chipRadius}" fill="${palette.colorBaseLt}" fill-opacity="0.95"/></svg>`;
                    composites.push({ input: Buffer.from(chipSvg, 'utf-8'), left: chipLeft, top: chipTop });

                    const iconBuffer = await sharp(faviconPath)
                        .resize(iconSize, iconSize, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
                        .png()
                        .toBuffer();
                    composites.push({ input: iconBuffer, left: iconLeft, top: iconTop });
                }
                if (normalizedTitle) {
                    const badgeOps = PreviewBuilder.buildTitleBadge({
                        canvasW: OG_W,
                        canvasH: OG_H,
                        anchorLeft: iconLeft + iconSize + Math.round(iconSize * 0.20),
                        anchorCenterY: iconTop + iconSize / 2,
                        maxRight: OG_W - SAFE_MARGIN,
                        title: normalizedTitle,
                        subtitle: normalizedSubtitle || undefined,
                        bgColor: cardBgColor,
                        fontSize: 48,
                        font,
                    });
                    const badge = await PreviewBuilder.rasterize(OG_W, OG_H, badgeOps, font);
                    composites.push({ input: badge.data, raw: { width: badge.width, height: badge.height, channels: 4 }, left: 0, top: 0 });
                }
            }

            await sharp(bgBuffer)
                .composite(composites)
                .jpeg({ quality: 85, mozjpeg: true })
                .toFile(tmpFile);
        });
    } catch (err) {
        if (err instanceof BlobNotFound) { warnMissingSource(ref); res.status(404).send('Asset not found'); return; }
        // SVG che sharp non rasterizza, formato che non decodifica (es. BMP non passato per webopt), file corrotto:
        // la card testuale, in JPEG come dichiarato dalla pagina, comunica più di un'icona muta o di un 500.
        console.warn(`[Preview] ${isSvg ? 'SVG' : 'Immagine'} non rasterizzabile, fallback a preview testuale:`, err);
        await renderPreviewText(res, title, subtitle, font, 'jpg');
        return;
    }
    AssetHandler.serveImage(res, cacheFile, cacheKey, previewFileName(title, 'jpg'));
}
