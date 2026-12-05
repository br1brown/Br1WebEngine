import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ImgBuilderService, TextBlockSpec } from '../services/img-builder.service';
import { paintOps, type DrawContext, type DrawOp, type MeasureFn } from '../services/img-draw';
import { canvasFontFor, canvasMeasureFor, registerCanvasFonts } from './canvas-fonts';
import { customFontFacePath } from './font-paths';
import { ContestoSito } from '../../../site';
import { SystemFont, type ResolvedFontChoice } from '../font-system';

/** Un'immagine da disegnare sotto il testo (la favicon della card testuale): byte del file e riquadro. */
export interface PreviewImage {
    data: Buffer;
    x: number;
    y: number;
    size: number;
}

/** Pixel RGBA non premoltiplicati di un'anteprima disegnata: sharp li compone e li codifica (`raw`). */
export interface RawPreview {
    data: Buffer;
    width: number;
    height: number;
}

interface PreviewCardOptions {
    /** Titolo principale della preview. */
    title: string;
    /** Subline opzionale su riga singola (troncata con ellissi se eccede). */
    subtitle?: string | null;
    /** Colore di sfondo dell'intera card. */
    bgColor: string;
    /** La card ha la favicon in alto a sinistra? Il riquadro lo dà `buildPreview` (`favicon`). */
    hasFavicon?: boolean;
    /** Colore principale del testo. */
    textColor?: string;
    /** Larghezza della card. */
    width?: number;
    /** Altezza della card. */
    height?: number;
    /** Font dei testi: disegna la card ed è quello con cui si misura. Default il font del sito. */
    font?: ResolvedFontChoice;
    /** Font-size del titolo principale. */
    titleFontSize?: number;
    /** Font-size della subline. */
    subtitleFontSize?: number;
    /** Dimensione quadrata favicon/logo. */
    faviconSize?: number;
    /** Padding orizzontale interno. */
    horizontalPadding?: number;
    /** Moltiplicatore line-height del titolo. */
    titleLineHeight?: number;
}

interface TitleBadgeOptions {
    /** Larghezza del livello del badge (deve combaciare con la cover OG). */
    canvasW: number;
    /** Altezza del livello del badge. */
    canvasH: number;
    /** X del bordo sinistro del badge (di solito a destra dell'icona favicon). */
    anchorLeft: number;
    /** Y del centro verticale a cui ancorare il badge (di solito il centro dell'icona). */
    anchorCenterY: number;
    /** Limite destro entro cui il badge non può sconfinare. */
    maxRight: number;
    /** Testo del badge (già normalizzato). */
    title: string;
    /** Subline opzionale su riga singola (troncata con ellissi se eccede). */
    subtitle?: string;
    /** Colore di sfondo del pill; il testo riceve automaticamente il contrasto WCAG. */
    bgColor: string;
    /** Font del badge: disegna il testo ed è quello con cui si misura. Default il font del sito;
     *  diverso con `DesignSystemPreset.og.testo`. */
    font?: ResolvedFontChoice;
    /** Override del font-size (default: FONT_PRIMARY). */
    fontSize?: number;
    /** Font-size della subline (default: ~55% di fontSize). */
    subtitleFontSize?: number;
    /** Padding orizzontale sinistro (default: fontSize × ImgBuilderService.PILL_PAD_H_RATIO). */
    hPadL?: number;
    /** Padding orizzontale destro (default: fontSize × ImgBuilderService.PILL_PAD_H_RATIO). */
    hPadR?: number;
    /** Padding verticale sopra/sotto il testo (default: fontSize × ImgBuilderService.PILL_PAD_V_RATIO). */
    vPad?: number;
    /** Opacità del pill (default: 1, piena — vedi ImgBuilderService.PillOptions.fillOpacity). */
    fillOpacity?: number;
}

export class PreviewBuilder {
    // =========================================================
    // DESIGN SYSTEM & TOKENS CONDIVISI
    // =========================================================

    // --- Tipografia ---
    /** Font size per elementi primari (Titolo preview, Testo badge). */
    static readonly FONT_PRIMARY = 56;
    /** Font size per la subline (preview testuale e badge sopra immagine). */
    static readonly FONT_SECONDARY = 30;
    /** Moltiplicatore line-height universale per tutti i testi multilinea */
    static readonly LINE_HEIGHT = 1.3;

    // --- Gap proporzionali (preview testuale) ---
    /** Gap tra la favicon e il titolo, come frazione di `titleFontSize`. */
    static readonly IDENTITY_GAP_RATIO = 0.5;
    /** Gap tra titolo e subline, come frazione di `subtitleFontSize`. */
    static readonly SUBTITLE_GAP_RATIO = 0.5;

    // --- Spaziature (Padding & Margini) ---
    /** Padding orizzontale globale del canvas della preview (safe-zone). */
    static readonly SPACING_LG = 80;

    // --- Opacità ---
    /** Opacità target per la subline attenuata. */
    static readonly OPACITY_TEXT_SECONDARY = 0.75;
    /** Opacità di default per lo sfondo del badge OG. */
    static readonly OPACITY_OVERLAY = 1;

    // --- Dimensioni Specifiche Preview ---
    static readonly CANVAS_WIDTH = 1200;
    static readonly CANVAS_HEIGHT = 630;
    /** Dimensione della favicon nella preview. */
    static readonly FAVICON_SIZE = 72;

    /** Versione dell'impaginazione: entra nella chiave della cache delle anteprime, così un cambio di layout non resta
     *  nascosto dietro le immagini già generate (anche fra due riavvii della stessa versione, quando la cache resta). */
    static readonly LAYOUT_VERSION = 4;

    // --- Limiti righe (anti-overflow verticale) ---
    /** Max righe del titolo nella preview testuale. */
    static readonly MAX_TITLE_LINES = 3;
    /** Max righe della subline nella preview testuale: una descrizione (es. «tipo · luogo · posti · costo») va a capo invece di
     *  perdere la coda, e oltre si chiude con «…». */
    static readonly MAX_SUBTITLE_LINES = 3;
    /** Max righe del badge titolo sopra l'immagine. */
    static readonly MAX_BADGE_LINES = 3;

    // =========================================================
    // CARD TESTUALE
    // =========================================================

    /** Il font del sito (`font.principale`), o Liberation se il design system non ne sceglie uno: nel browser in quel caso
     *  vale il font di sistema di chi legge, che il server non conosce. È anche il ripiego di ogni og:image per i glifi
     *  che il font scelto non ha. */
    static fontPrincipale(): ResolvedFontChoice {
        return ContestoSito.config.aspetto.font.principale ?? SystemFont.Liberation;
    }

    /** Misura nel font `font`, col motore che poi disegna: il testo misurato è quello che si vede. */
    private static measureIn(font: ResolvedFontChoice): MeasureFn {
        PreviewBuilder.ensureFonts();
        return canvasMeasureFor(font, PreviewBuilder.fontPrincipale());
    }

    /** I font delle og:image, registrati alla prima anteprima se l'avvio non l'ha già fatto (`server.ts` li registra e
     *  ne controlla l'esito prima di ascoltare; in sviluppo con `ng serve` il server non passa di lì). */
    static ensureFonts(): ReturnType<typeof registerCanvasFonts> {
        // I SystemFont del design system, più Liberation se è il font delle og:image perché il sito non sceglie un principale.
        const principale = PreviewBuilder.fontPrincipale();
        const systemFonts = typeof principale === 'string' ? [...ContestoSito.config.fonts.systemFonts, principale] : ContestoSito.config.fonts.systemFonts;
        return registerCanvasFonts(systemFonts, ContestoSito.config.fonts.customFonts, customFontFacePath);
    }

    /** Disegna `ops` (sopra `images`) su un canvas `width`×`height` trasparente, nel font `font`, e ne restituisce i pixel. */
    static async rasterize(width: number, height: number, ops: readonly DrawOp[], font: ResolvedFontChoice, images: readonly PreviewImage[] = []): Promise<RawPreview> {
        PreviewBuilder.ensureFonts();
        const canvas = createCanvas(width, height);
        const ctx = canvas.getContext('2d');
        for (const image of images) ctx.drawImage(await loadImage(image.data), image.x, image.y, image.size, image.size);
        paintOps(ctx as unknown as DrawContext, ops, canvasFontFor(font, PreviewBuilder.fontPrincipale()));
        return { data: Buffer.from(ctx.getImageData(0, 0, width, height).data.buffer), width, height };
    }

    /** Risolve tutte le opzioni della preview applicando normalizzazione e fallback ai token del Design System. */
    static resolvePreviewBuilder(opts: PreviewCardOptions) {
        const font = opts.font ?? this.fontPrincipale();
        const textColor = opts.textColor ?? ImgBuilderService.getReadableTextColor(opts.bgColor);
        return {
            title: ImgBuilderService.normalizeWhitespace(opts.title),
            subtitle: ImgBuilderService.normalizeWhitespace(opts.subtitle ?? ''),
            bgColor: opts.bgColor,
            hasFavicon: opts.hasFavicon ?? false,
            textColor,
            mutedTextColor: ImgBuilderService.mutedTextColor(textColor, opts.bgColor, this.OPACITY_TEXT_SECONDARY),
            width: Math.max(1, Math.ceil(opts.width ?? this.CANVAS_WIDTH)),
            height: Math.max(1, Math.ceil(opts.height ?? this.CANVAS_HEIGHT)),
            font,
            titleFontSize: opts.titleFontSize ?? this.FONT_PRIMARY,
            subtitleFontSize: opts.subtitleFontSize ?? this.FONT_SECONDARY,
            faviconSize: opts.faviconSize ?? this.FAVICON_SIZE,
            horizontalPadding: opts.horizontalPadding ?? this.SPACING_LG,
            titleLineHeight: opts.titleLineHeight ?? this.LINE_HEIGHT,
        };
    }

    /** Impagina la card testuale: favicon (il riquadro, da disegnare a parte), titolo e subline opzionale. */
    static buildPreview(opts: PreviewCardOptions): { ops: DrawOp[]; width: number; height: number; favicon: { x: number; y: number; size: number } | null } {
        const r = this.resolvePreviewBuilder(opts);

        const margin = r.horizontalPadding;
        const leftX = margin;
        const maxWidthPx = r.width - margin * 2;

        const hasFavicon = r.hasFavicon;
        const identityIconSize = hasFavicon ? r.faviconSize : 0;

        const identityGap = Math.round(r.titleFontSize * this.IDENTITY_GAP_RATIO);
        const contentTop = margin + (hasFavicon ? identityIconSize + identityGap : 0);

        // La subline si spezza prima del titolo: il suo spazio (righe vere, non il massimo) va tolto a quello del titolo.
        const measure = this.measureIn(r.font);
        const hasSubtitle = r.subtitle.length > 0;
        const subtitleGap = Math.round(r.subtitleFontSize * this.SUBTITLE_GAP_RATIO);
        const subtitleLineStep = r.subtitleFontSize * this.LINE_HEIGHT;
        const subtitleLines = hasSubtitle
            ? ImgBuilderService.wrapText(r.subtitle, maxWidthPx, r.subtitleFontSize, (t: string) => measure(t, r.subtitleFontSize, false), this.MAX_SUBTITLE_LINES)
            : [];
        const reservedForSubtitle = hasSubtitle
            ? subtitleGap + r.subtitleFontSize + (subtitleLines.length - 1) * subtitleLineStep
            : 0;

        const titleLineStep = r.titleFontSize * r.titleLineHeight;
        const maxTitleBudget = r.titleFontSize + (this.MAX_TITLE_LINES - 1) * titleLineStep;
        const availableTitleHeight = Math.min(
            r.height - contentTop - margin - reservedForSubtitle,
            maxTitleBudget,
        );
        const blocks: TextBlockSpec[] = [
            { text: r.title, baseFontSize: r.titleFontSize, lineHeight: r.titleLineHeight, maxLines: this.MAX_TITLE_LINES, bold: true },
        ];
        const titleFit = ImgBuilderService.fitTextBlocks(blocks, maxWidthPx, availableTitleHeight, 0, {
            minScale: 1, measureFn: measure,
        }).blocks[0];

        // Le righe hanno la linea di base a `fontSize` dalla cima del blocco, poi un passo di riga ciascuna.
        let topY = contentTop;
        const ops: DrawOp[] = [{ kind: 'rect', x: 0, y: 0, w: r.width, h: r.height, fill: r.bgColor }];
        titleFit.lines.forEach((line, i) => ops.push({
            kind: 'text', x: leftX, y: topY + titleFit.fontSize + i * titleFit.lineStep, text: line, size: titleFit.fontSize,
            weight: 700, color: r.textColor, align: 'left', baseline: 'alphabetic',
        }));
        topY += titleFit.blockHeight;

        if (hasSubtitle) {
            topY += subtitleGap;
            subtitleLines.forEach((line, i) => ops.push({
                kind: 'text', x: leftX, y: topY + r.subtitleFontSize + i * subtitleLineStep, text: line, size: r.subtitleFontSize,
                weight: 400, color: r.mutedTextColor, align: 'left', baseline: 'alphabetic',
            }));
        }

        return {
            ops, width: r.width, height: r.height,
            favicon: hasFavicon ? { x: leftX, y: margin, size: identityIconSize } : null,
        };
    }

    // =========================================================
    // BADGE SOPRA L'IMMAGINE
    // =========================================================

    /** Impagina il pill/badge del titolo sopra l'immagine. */
    static buildTitleBadge(opts: TitleBadgeOptions): DrawOp[] {
        const fontSize = opts.fontSize ?? this.FONT_PRIMARY;
        const font = opts.font ?? this.fontPrincipale();
        const pill = ImgBuilderService.buildPill({
            text: opts.title,
            subtitle: opts.subtitle,
            bgColor: opts.bgColor,
            maxWidth: opts.maxRight - opts.anchorLeft,
            x: opts.anchorLeft,
            anchorCenterY: opts.anchorCenterY,
            fontSize,
            subtitleFontSize: opts.subtitleFontSize,
            lineHeight: this.LINE_HEIGHT,
            maxLines: this.MAX_BADGE_LINES,
            hPadL: opts.hPadL,
            hPadR: opts.hPadR,
            vPad: opts.vPad,
            fillOpacity: opts.fillOpacity ?? this.OPACITY_OVERLAY,
            measureFn: this.measureIn(font),
        });

        return pill.ops;
    }
}
