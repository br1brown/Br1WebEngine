/** Disegno delle immagini generate: l'impaginazione (`ImgBuilderService`) produce un elenco di operazioni, e un solo
 *  pittore le disegna su un canvas 2D. Lo stesso pittore gira nel browser (canvas del DOM, font del sito caricati con
 *  `@font-face`) e sul server (`@napi-rs/canvas`, font registrati da `server/canvas-fonts.ts`): misura e disegno
 *  passano dallo stesso contesto e dallo stesso font, quindi il testo che si è misurato è quello che si vede.
 *  Niente SVG intermedio: un SVG disegnato come immagine non vede i `@font-face` della pagina (il browser lo isola) e,
 *  sul server, il suo motore di testo non compone bandiere ed emoji composte. Nessun import da Angular né dal server:
 *  lo usano entrambi i lati. */

/** Peso del testo: le immagini usano soltanto regular e grassetto, come i font del catalogo. */
export type DrawWeight = 400 | 700;

/** Un'operazione di disegno, in pixel del canvas. */
export type DrawOp =
    /** Rettangolo pieno, con angoli arrotondati se `radius` è dato. */
    | { kind: 'rect'; x: number; y: number; w: number; h: number; fill: string; opacity?: number; radius?: number }
    /** Rettangolo sfumato in verticale: lo stesso colore, dall'opacità `from` (in alto) a `to` (in basso). */
    | { kind: 'fade'; x: number; y: number; w: number; h: number; color: string; from: number; to: number }
    /** Una riga di testo. `y` è la linea di base (`alphabetic`) o il centro della riga (`middle`). */
    | { kind: 'text'; x: number; y: number; text: string; size: number; weight: DrawWeight; color: string; align: 'left' | 'center'; baseline: 'alphabetic' | 'middle' };

/** Il font di una riga: dimensione e peso → valore di `ctx.font` (es. `700 48px "Roboto", sans-serif`). */
export type DrawFont = (sizePx: number, weight: DrawWeight) => string;

/** Larghezza di un testo nel font dell'immagine: (testo, dimensione, grassetto) → pixel. */
export type MeasureFn = (text: string, fontSizePx: number, bold: boolean) => number;

/** Il sottoinsieme del contesto 2D che serve al pittore: `CanvasRenderingContext2D` del browser e il contesto di
 *  `@napi-rs/canvas` lo soddisfano entrambi. */
export interface DrawContext {
    font: string;
    fillStyle: unknown;
    globalAlpha: number;
    textAlign: string;
    textBaseline: string;
    save(): void;
    restore(): void;
    beginPath(): void;
    fill(): void;
    fillRect(x: number, y: number, w: number, h: number): void;
    roundRect(x: number, y: number, w: number, h: number, radii?: number): void;
    fillText(text: string, x: number, y: number): void;
    measureText(text: string): { width: number };
    createLinearGradient(x0: number, y0: number, x1: number, y1: number): { addColorStop(offset: number, color: string): void };
}

/** `DrawFont` da uno stack CSS: il caso del browser, dove i font del sito sono già `@font-face` della pagina. */
export function cssFont(stack: string): DrawFont {
    return (sizePx, weight) => `${weight} ${sizePx}px ${stack}`;
}

/** Misura sul contesto `ctx` nel font `font`: lo stesso contesto e lo stesso font che poi disegnano. */
export function measureWith(ctx: DrawContext, font: DrawFont): MeasureFn {
    return (text, fontSizePx, bold) => {
        ctx.font = font(fontSizePx, bold ? 700 : 400);
        return ctx.measureText(text).width;
    };
}

/** `#rrggbb` (o `#rgb`) con opacità → `rgba()`, per le tappe di una sfumatura. Un colore in altra forma resta com'è. */
function withAlpha(color: string, alpha: number): string {
    const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(color.trim())?.[1];
    if (!hex) return color;
    const full = hex.length === 3 ? hex.split('').map(c => c + c).join('') : hex;
    const n = parseInt(full, 16);
    return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** Disegna `ops` in ordine su `ctx`, nel font dato da `font`. Lascia il contesto com'era. */
export function paintOps(ctx: DrawContext, ops: readonly DrawOp[], font: DrawFont): void {
    for (const op of ops) {
        ctx.save();
        if (op.kind === 'rect') {
            ctx.globalAlpha = op.opacity ?? 1;
            ctx.fillStyle = op.fill;
            if (op.radius) {
                ctx.beginPath();
                ctx.roundRect(op.x, op.y, op.w, op.h, op.radius);
                ctx.fill();
            } else {
                ctx.fillRect(op.x, op.y, op.w, op.h);
            }
        } else if (op.kind === 'fade') {
            const gradient = ctx.createLinearGradient(0, op.y, 0, op.y + op.h);
            gradient.addColorStop(0, withAlpha(op.color, op.from));
            gradient.addColorStop(1, withAlpha(op.color, op.to));
            ctx.fillStyle = gradient;
            ctx.fillRect(op.x, op.y, op.w, op.h);
        } else {
            ctx.font = font(op.size, op.weight);
            ctx.fillStyle = op.color;
            ctx.textAlign = op.align;
            ctx.textBaseline = op.baseline;
            ctx.fillText(op.text, op.x, op.y);
        }
        ctx.restore();
    }
}
