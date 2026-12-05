import { existsSync, readFileSync } from 'node:fs';
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { readTables } from './sfnt-tables';
import { closestFace, SYSTEM_FONTS, type AppFontConfig } from '../../font-system';
import { customFontFacePath } from '../../server/font-paths';

/** Fallback font metric-compatibile (`size-adjust`/`ascent-override`/…): evita il salto di riga (CLS) quando il font
 *  self-hosted arriva dopo il ripiego di `font-display: swap`. Il ripiego è un font che il visitatore ha già (Arial,
 *  Times New Roman, Courier New), quindi le sue misure sono costanti qui sotto, non un file da installare: il build
 *  legge soltanto il font vero. `null` se il file manca o dà numeri implausibili — mai un valore sbagliato. */

type Generic = 'sans-serif' | 'serif' | 'monospace';

/** Misure verticali in unità dell'em (hhea, divise per unitsPerEm) e larghezza media di un carattere di `CAMPIONE`, in em. */
interface FontMetrics {
    ascent: number;
    descent: number; // positivo: la profondità sotto la baseline
    lineGap: number;
    charWidth: number;
}

/** Il testo su cui si misura la larghezza media: prosa mista (italiano e inglese, cifre, punteggiatura), perché il
 *  confronto conta sul testo che il sito mostra. Una media sull'intero repertorio di glifi del file (`OS/2.xAvgCharWidth`)
 *  dipende da quanti simboli e alfabeti il font porta, non da quanto è largo il testo. */
const CAMPIONE = 'Il testo di ripiego occupa lo stesso spazio del font vero: the quick brown fox jumps over the lazy dog, 0123456789.';

/** I font di ripiego per genere: le misure di Arial, Times New Roman e Courier New (hhea su 2048 unità e larghezza media
 *  di `CAMPIONE`, misurate sui Liberation, che ne copiano le metriche glifo per glifo) e i nomi da chiedere a `local()`
 *  nell'ordine in cui li ha chi legge: Windows/macOS/iOS, poi Linux, poi ChromeOS. Cambiando `CAMPIONE` le tre
 *  `charWidth` vanno rimisurate. */
const RIPIEGO: Record<Generic, FontMetrics & { local: readonly string[] }> = {
    'sans-serif': { ascent: 1854 / 2048, descent: 434 / 2048, lineGap: 67 / 2048, charWidth: 0.43794, local: ['Arial', 'Liberation Sans', 'Arimo'] },
    serif: { ascent: 1825 / 2048, descent: 443 / 2048, lineGap: 87 / 2048, charWidth: 0.39992, local: ['Times New Roman', 'Liberation Serif', 'Tinos'] },
    monospace: { ascent: 1705 / 2048, descent: 615 / 2048, lineGap: 0, charWidth: 0.60010, local: ['Courier New', 'Liberation Mono', 'Cousine'] },
};

let misure = 0;

/** Misure del font vero: le verticali da head/hhea (`sfnt-tables.ts`), la larghezza media misurando `CAMPIONE` col
 *  motore delle og:image (`@napi-rs/canvas`), sotto un nome interno che nessun font installato porta. */
function readMetrics(file: string): FontMetrics {
    const { b, table } = readTables(readFileSync(file));
    const head = table['head'];
    const hhea = table['hhea'];
    if (head == null || hhea == null) throw new Error('tabella head/hhea mancante');
    const unitsPerEm = b.readUInt16BE(head + 18);
    if (unitsPerEm <= 0) throw new Error('unitsPerEm non valido');
    const family = `br1-metrica-${++misure}`;   // un nome per file: due file sotto la stessa famiglia si contenderebbero la scelta
    if (GlobalFonts.registerFromPath(file, family) === null) throw new Error('il file non si apre');
    const ctx = createCanvas(1, 1).getContext('2d');
    ctx.font = `1000px "${family}"`;
    return {
        ascent: b.readInt16BE(hhea + 4) / unitsPerEm,
        descent: Math.abs(b.readInt16BE(hhea + 6)) / unitsPerEm,
        lineGap: b.readInt16BE(hhea + 8) / unitsPerEm,
        charWidth: ctx.measureText(CAMPIONE).width / 1000 / [...CAMPIONE].length,
    };
}

/** Descrittori CSS del fallback (già in `%`, `_tokens.scss` li interpola così come sono). */
interface FontFallbackOverride {
    ascentOverride: string;
    descentOverride: string;
    lineGapOverride: string;
    sizeAdjust: string;
}

/** `size-adjust` porta il ripiego alla larghezza del font vero; le misure verticali del font vero si riproporzionano
 *  sull'em così scalato. `null` se i numeri escono dal range plausibile per un font reale. */
function computeOverride(target: FontMetrics, fallback: FontMetrics): FontFallbackOverride | null {
    const sizeAdjust = target.charWidth / fallback.charWidth;
    const ascentOverride = target.ascent / sizeAdjust;
    const descentOverride = target.descent / sizeAdjust;
    const lineGapOverride = target.lineGap / sizeAdjust;

    // Backstop di insensatezza, non un filtro sul buon gusto tipografico: qualunque font reale sta ben dentro questi margini.
    if (!(sizeAdjust > 0.5 && sizeAdjust < 2)) return null;
    if (!(ascentOverride > 0.5 && ascentOverride < 1.3)) return null;
    if (!(descentOverride > 0 && descentOverride < 0.6)) return null;
    if (!(lineGapOverride >= 0 && lineGapOverride < 0.6)) return null;

    const pct = (n: number): string => `${Math.round(n * 10000) / 100}%`;
    return { ascentOverride: pct(ascentOverride), descentOverride: pct(descentOverride), lineGapOverride: pct(lineGapOverride), sizeAdjust: pct(sizeAdjust) };
}

/** Dati per la `@font-face` di fallback e per lo stack CSS che la referenzia (`theme-scss.ts`). */
interface FontFallbackTheme extends FontFallbackOverride {
    /** Family del font vero, per inserire `fallbackFamily` subito dopo nello stack CSS. */
    targetFamily: string;
    /** Nome sintetico della `@font-face` di fallback (mai una family reale: evita collisioni). */
    fallbackFamily: string;
    /** Valore di `src`: un `local()` per ogni font di `RIPIEGO` del genere. */
    src: string;
}

/** Fallback solo per `font.principale`, l'unico usato su ogni pagina. Un `CustomFontDef` non dichiara il genere:
 *  sans-serif, come in `describe()` di font-system.ts. `null` se non self-hosted, file assente, o metriche non
 *  lette/implausibili — mai un errore che ferma `generate:statics`. */
export function buildFontFallback(config: AppFontConfig): FontFallbackTheme | null {
    const choice = config.principale;
    if (choice == null) return null;

    const system = typeof choice === 'string' ? SYSTEM_FONTS[choice] : null;
    const font = system ?? (typeof choice === 'string' ? null : choice);
    const face = font ? closestFace(font.faces, 400) : undefined;
    if (!font || !face) return null;
    const targetFamily = font.family;
    const generic: Generic = system ? system.generic : 'sans-serif';
    const targetFile = system ? face.file : customFontFacePath(face.file);
    const ripiego = RIPIEGO[generic];

    // Il font vero è già il ripiego (un Liberation, o lo stesso Arial): l'override sarebbe 100%, inutile.
    if (ripiego.local.includes(targetFamily)) return null;
    if (!existsSync(targetFile)) return null;

    try {
        const override = computeOverride(readMetrics(targetFile), ripiego);
        if (!override) return null;
        const src = ripiego.local.map(nome => `local("${nome}")`).join(', ');
        return { targetFamily, fallbackFamily: `${targetFamily} Fallback`, src, ...override };
    } catch (err) {
        console.warn(`[font-fallback] "${targetFamily}": metriche non calcolabili, nessun fallback metric-matched (font-display: swap resta attivo): ${(err as Error).message}`);
        return null;
    }
}
