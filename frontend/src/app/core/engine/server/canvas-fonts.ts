import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { choiceKey, EMOJI_FONT_FILE, SYSTEM_FONTS, type SystemFont, type CustomFont, type ResolvedFontChoice } from '../font-system';
import { measureWith, type DrawContext, type DrawFont, type MeasureFn } from '../services/img-draw';

/** I font delle immagini generate dal server (og:image), registrati in `@napi-rs/canvas` (Skia) dai loro file: i
 *  `SystemFont` richiesti dai percorsi di `SYSTEM_FONTS`, ogni font custom del design system dalla cartella `fonts/` del progetto
 *  (TTF, OTF, WOFF, WOFF2, anche variabili: Skia li apre tutti, nessuna conversione), più il font emoji a colori.
 *
 *  Garanzia: ogni faccia è registrata dal SUO file, sotto un nome di famiglia interno (`br1-<key>`) che nessun font del
 *  sistema porta, con il peso e lo stile dichiarati (come una regola `@font-face`). Il font che si disegna è quindi
 *  quello dichiarato, mai un omonimo installato, e il peso lo sceglie Skia come lo sceglie il browser: la faccia più
 *  vicina, e un grassetto o un corsivo che il font non ha sono sintetizzati, come nel browser. Una faccia che non si
 *  registra (file assente, rotto, formato non letto) è un errore elencato da `registerCanvasFonts`: nel container ferma
 *  l'avvio (`OG_FONTS_STRICT`), altrove è un avviso.
 *
 *  Ripiego per i glifi che il font scelto non ha: il font principale del sito (un titolo in un font decorativo senza
 *  cirillico esce nel font del sito, come nel browser), poi l'emoji: ultima, altrimenti le cifre diventano emoji. Nessun
 *  import da `site.ts`: font e ripiego arrivano come argomenti, così lo usa anche il controllo di build. */

/** Famiglia interna di un font (`SystemFont` o `key` di un `CustomFontDef`): mai il nome vero, che potrebbe coincidere con
 *  un font installato nel sistema e farsi scegliere al posto del file dichiarato. */
function familyOf(key: string): string {
    return `br1-${key}`;
}

const EMOJI_FAMILY = 'br1-emoji';

/** Esito della registrazione: le facce registrate e, una riga per faccia, quelle che non lo sono state. */
export interface CanvasFontsReport {
    registered: number;
    failures: string[];
}

let report: CanvasFontsReport | null = null;

/** Registra una faccia; `false` se Skia non la apre (file assente, rotto, formato non letto). */
function registerFace(file: string, family: string, weight: number, style: 'normal' | 'italic'): boolean {
    try {
        return GlobalFonts.registerFromPath(file, family, { weight: String(weight), style }) !== null;
    } catch {
        return false;
    }
}

/** Registra i `SystemFont` di `systemFonts`, il font emoji e i font custom di `customFonts` (`facePath` risolve il nome di
 *  file di una faccia nel suo percorso). Una volta per processo: le chiamate successive restituiscono il primo esito. */
export function registerCanvasFonts(systemFonts: readonly SystemFont[], customFonts: readonly CustomFont[], facePath: (file: string) => string): CanvasFontsReport {
    if (report) return report;
    const failures: string[] = [];
    let registered = 0;
    const register = (file: string, family: string, weight: number, style: 'normal' | 'italic', label: string): void => {
        if (registerFace(file, family, weight, style)) registered++;
        else failures.push(`${label} (${weight} ${style}): ${file} non registrato`);
    };

    for (const key of new Set(systemFonts)) {
        for (const face of SYSTEM_FONTS[key].faces) register(face.file, familyOf(key), face.weight, face.style, `SystemFont.${key}`);
    }
    register(EMOJI_FONT_FILE, EMOJI_FAMILY, 400, 'normal', 'font emoji');
    for (const font of customFonts) {
        for (const face of font.faces) register(facePath(face.file), familyOf(font.key), face.weight, face.style, `font "${font.key}"`);
    }
    report = { registered, failures };
    return report;
}

/** Il `ctx.font` di un'og:image disegnata in `choice`: il font, il ripiego (il font principale del sito, se diverso),
 *  l'emoji. Il peso è sempre scritto (con un font variabile è quello a scegliere l'istanza). */
export function canvasFontFor(choice: ResolvedFontChoice, ripiego: ResolvedFontChoice): DrawFont {
    const families = [...new Set([choiceKey(choice), choiceKey(ripiego)])].map(familyOf);
    const stack = [...families, EMOJI_FAMILY].map(f => `"${f}"`).join(', ');
    return (sizePx, weight) => `${weight} ${sizePx}px ${stack}`;
}

/** Contesto di sola misura: `measureText` dipende dal font, non dalle dimensioni del canvas. */
let measureCtx: DrawContext | null = null;

/** Misura in `choice` col motore che disegna l'og:image: il testo misurato è quello disegnato. */
export function canvasMeasureFor(choice: ResolvedFontChoice, ripiego: ResolvedFontChoice): MeasureFn {
    measureCtx ??= createCanvas(1, 1).getContext('2d') as unknown as DrawContext;
    return measureWith(measureCtx, canvasFontFor(choice, ripiego));
}
