import { Injectable, inject } from '@angular/core';
import { AppearanceService } from './appearance.service';
import { bodyStack, SystemFont, systemFontWebStack } from '../font-system';
import { ContestoSito } from '../../../site';
import { cssFont, measureWith, paintOps, type DrawOp, type MeasureFn } from './img-draw';
import { injectIsBrowser } from '../utils/platform';

/** Servizio di generazione immagini a partire da testo: l'impaginazione (statica, pura, usata anche dal server per le
 *  og:image) produce operazioni di disegno (`img-draw.ts`), che un solo pittore disegna su un canvas 2D. */

// ─── Tipi pubblici ────────────────────────────────────────────────────────────

/** Modalità di calcolo delle dimensioni rispetto al testo. */
export type ImgRenderMode = 'exactInLine' | 'wrap' | 'fixedRatio' | 'fit';

/** Opzioni per i metodi istanza (default letti dal tema). */
export interface ImgBuildOptions {
    /** Ruolo colore (bottone/CTA) da usare al posto del brand puro. Default: assente. */
    colorRole?: 'primary' | 'secondary';
    /** Colore di sfondo. Default: brand puro (`colorTema`), o semantico se `colorRole` è presente. */
    bgColor?: string;
    /** Colore del testo esadecimale. Default: calcolato per massimo contrasto WCAG sul bgColor. */
    textColor?: string;
    /** Dimensione del font in pixel. Default: 40. */
    fontSize?: number;
    /** Font di sistema (es. `SystemFont.Roboto`). Default: il font web risolto del sito (corpo). */
    fontFamily?: SystemFont;
    /** Rapporto d'aspetto dell'immagine finale. Default: '4:3'. */
    ratio?: '4:3' | '16:9' | '1:1' | '9:16';
    /** Larghezza massima in pixel. Default: 1000. */
    maxWidth?: number;
    /** Moltiplicatore di interlinea rispetto al fontSize. Default: 1.4. */
    lineHeight?: number;
    /** Modalità di layout. Default: 'wrap'. */
    renderMode?: ImgRenderMode;
    /** Solo per renderMode 'fit': scala minima del font prima di troncare. Default: 0.5. */
    minFontScale?: number;
    /** Solo per renderMode 'fit': righe massime prima del troncamento con ellissi. Default: 6. */
    maxLines?: number;
}

/** Opzioni risolte con tutti i campi obbligatori per layoutPlain. */
export interface ImgBuildResolved {
    bgColor: string;
    textColor: string;
    fontSize: number;
    /** Stack font completo pronto per `ctx.font`, es. 'Arial, sans-serif, "Apple Color Emoji"'. */
    fontFamily: string;
    ratio: '4:3' | '16:9' | '1:1' | '9:16';
    maxWidth: number;
    lineHeight: number;
    renderMode: ImgRenderMode;
    /** Solo 'fit': scala minima del font prima di troncare. */
    minFontScale: number;
    /** Solo 'fit': righe massime prima del troncamento con ellissi. */
    maxLines: number;
}

// ─── Tipi shrink-to-fit ─────────────────────────────────────────────────────────

/** Un blocco di testo da far entrare (es. titolo, sottotitolo). */
export interface TextBlockSpec {
    /** Testo del blocco (già normalizzato dal chiamante). */
    text: string;
    /** Font-size a scala piena (verrà ridotto in proporzione durante lo shrink). */
    baseFontSize: number;
    /** Moltiplicatore di interlinea del blocco. */
    lineHeight: number;
    /** Numero massimo di righe oltre cui troncare con ellissi (ultima risorsa). */
    maxLines: number;
    /** Il blocco è in grassetto? Incide solo sulla misura della larghezza. Default: false. */
    bold?: boolean;
}

/** Risultato di layout di un singolo blocco dopo il fit. */
export interface FittedBlock {
    /** Font-size finale (dopo l'eventuale shrink). */
    fontSize: number;
    /** Righe wrappate (eventualmente troncate con ellissi). */
    lines: string[];
    /** Passo verticale tra una riga e l'altra (fontSize · lineHeight). */
    lineStep: number;
    /** Altezza del blocco (fontSize + righe extra · lineStep). */
    blockHeight: number;
}

/** Opzioni del fit. La misura è iniettabile: canvas nel browser, tabella font sul server. */
export interface FitOptions {
    /** Scala minima del font sotto cui non scendere (poi si tronca). Default: 0.6. */
    minScale?: number;
    /** Passo di riduzione della scala a ogni tentativo. Default: 0.05. */
    step?: number;
    /** Misura size-aware della larghezza. Default: stima `text.length · fontSize · 0.55`. */
    measureFn?: MeasureFn;
}

/** Esito complessivo del fit di uno o più blocchi entro un'altezza disponibile. */
export interface FitResult {
    /** Scala del font applicata (1 = nessuna riduzione). */
    scale: number;
    /** Blocchi risolti, nello stesso ordine di input. */
    blocks: FittedBlock[];
    /** Altezza totale occupata dal testo (somma blocchi + gap tra blocchi). */
    textHeight: number;
    /** True se è stato necessario troncare con ellissi (non bastava lo shrink). */
    truncated: boolean;
}

// ─── Tipi pill/badge ────────────────────────────────────────────────────────────

/** Opzioni per buildPill (chip/badge arrotondato con testo e sfondo). */
export interface PillOptions {
    /** Testo principale del pill, in grassetto. */
    text: string;
    /** Subline opzionale su riga singola (troncata con ellissi se eccede). */
    subtitle?: string;
    /** Colore di sfondo del pill. */
    bgColor: string;
    /** Larghezza massima totale del pill (padding compreso). */
    maxWidth: number;
    /** Coordinata X del bordo sinistro. */
    x: number;
    /** Coordinata Y del bordo superiore. */
    y?: number;
    /** Coordinata Y del centro verticale a cui ancorare il pill. */
    anchorCenterY?: number;
    /** Font-size del testo principale. Default: 40. */
    fontSize?: number;
    /** Font-size della subline. Default: ~55% di fontSize. */
    subtitleFontSize?: number;
    /** Moltiplicatore line-height del testo principale. Default: 1.3. */
    lineHeight?: number;
    /** Max righe del testo principale prima del troncamento. Default: 3. */
    maxLines?: number;
    /** Padding orizzontale sinistro. Default: fontSize * 0.85. */
    hPadL?: number;
    /** Padding orizzontale destro. Default: fontSize * 0.85. */
    hPadR?: number;
    /** Padding verticale sopra/sotto il testo. Default: fontSize * 0.45. */
    vPad?: number;
    /** Opacità di riempimento del pill. Default: 1. */
    fillOpacity?: number;
    /** Funzione di misura della larghezza del testo, nel font con cui il pill verrà disegnato. */
    measureFn?: MeasureFn;
}

/** Esito di buildPill (operazioni di disegno e dimensioni). */
export interface PillResult {
    /** Operazioni di disegno del pill (`paintOps`). */
    ops: DrawOp[];
    /** Larghezza finale del pill. */
    width: number;
    /** Altezza finale del pill. */
    height: number;
    /** Coordinata Y del bordo superiore effettivamente usata. */
    y: number;
}

/** Opzioni per overlay pill con posizionamento automatico via corner/margin. */
export interface PillOverlayOptions extends Omit<PillOptions, 'x' | 'y' | 'anchorCenterY' | 'maxWidth' | 'bgColor' | 'measureFn'> {
    /** Colore di sfondo. Default: brand puro (`colorTema`), o semantico se `colorRole` è presente. */
    bgColor?: string;
    /** Ruolo colore (bottone/CTA) da usare al posto del brand puro. Default: assente. */
    colorRole?: 'primary' | 'secondary';
    /** Angolo del canvas su cui ancorare il pill. Default: 'bottom-left'. */
    corner?: 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
    /** Distanza dai bordi del canvas in px. Default: 24. */
    margin?: number;
    /** Larghezza massima del pill. Default: larghezza canvas - margin * 2. */
    maxWidth?: number;
    /** Stack font del pill. Default: il font del corpo del sito. */
    fontFamily?: string;
}

/** Opzioni di adattamento dell'immagine di base al canvas finale. */
export interface ImageCanvasOptions {
    /** Larghezza finale del canvas. */
    width?: number;
    /** Altezza finale del canvas. */
    height?: number;
    /** Modalità di adattamento proporzioni. 'cover'/'contain' sono le classiche CSS; 'cropTop'
     *  riempie sempre la larghezza intera e, se l'immagine supera targetH, ritaglia dal basso —
     *  mai zoomata sui lati (a differenza di 'cover'), mai deformata. Default: 'cover'. */
    fit?: 'cover' | 'contain' | 'cropTop';
    /** Modalità di disegno dello sfondo ('direct' | 'blurred'). Default: 'direct'. */
    background?: 'direct' | 'blurred';
    /** Disegno dell'immagine nitida sopra lo sfondo sfocato ('contain' | 'inset' | 'none'). */
    foreground?: 'contain' | 'inset' | 'none';
    /** Solo con foreground: 'inset'. Altezza massima del riquadro nitido (frazione di height). Default: 0.5. */
    insetHeightRatio?: number;
    /** Colore di riempimento iniziale del canvas (previene trasparenze indesiderate). */
    backdropColor?: string;
}

/** Opzioni per buildCaption (fascia scrim con testo e subline). */
export interface CaptionOptions {
    /** Larghezza del canvas. */
    canvasW: number;
    /** Altezza del canvas. */
    canvasH: number;
    /** Testo principale della caption. */
    text: string;
    /** Sottotitolo opzionale a riga singola. */
    subtitle?: string;
    /** Posizione della fascia ('top' | 'bottom' | 'center'). Default: 'bottom'. */
    position?: 'top' | 'bottom' | 'center';
    /** Colore pieno dello scrim. Default: '#000000'. */
    scrimColor?: string;
    /** Opacità della zona piena dello scrim. Default: 1. */
    scrimOpacity?: number;
    /** Altezza della sfumatura come frazione di canvasH. Default: 0.12. */
    fadeRatio?: number;
    /** Font-size del testo principale. Default: proporzionale a canvasH (~9%). */
    fontSize?: number;
    /** Font-size della subline. Default: ~55% di fontSize. */
    subtitleFontSize?: number;
    /** Moltiplicatore line-height del testo principale. Default: 1.3. */
    lineHeight?: number;
    /** Righe massime del testo principale. Default: 4. */
    maxLines?: number;
    /** Scala minima del font prima di troncare con ellissi. Default: 0.5. */
    minFontScale?: number;
    /** Padding orizzontale dello scrim. Default: fontSize * CAPTION_PAD_H_RATIO (1.25). */
    paddingH?: number;
    /** Padding verticale del blocco testo. Default: fontSize * CAPTION_PAD_V_RATIO (0.75). */
    paddingV?: number;
    /** Funzione di misura del testo, nel font con cui la caption verrà disegnata. */
    measureFn?: MeasureFn;
}

/** Opzioni per overlay caption con scrimColor opzionale da tema. */
export interface CaptionOverlayOptions extends Omit<CaptionOptions, 'canvasW' | 'canvasH' | 'measureFn' | 'scrimColor'> {
    /** Colore pieno dello scrim. Default: brand puro (`colorTema`), o semantico se `colorRole` è presente. */
    scrimColor?: string;
    /** Ruolo colore (bottone/CTA) da usare al posto del brand puro. Default: assente. */
    colorRole?: 'primary' | 'secondary';
    /** Stack font della caption. Default: il font del corpo del sito. */
    fontFamily?: string;
}

/** Opzioni per {@link ImgBuilderService.buildCanvasWithFittedCaption}: come
 *  {@link CaptionOverlayOptions}, meno `minFontScale`/`maxLines` — li calcola da sé (`canvasH` è
 *  già dimensionato per la scala piena, passarli non avrebbe alcun effetto: la prima scala
 *  tentata da `fitTextBlocks` è sempre 1 ed entra sempre) — e con `maxImageRatio` in aggiunta. */
export interface FittedCaptionOptions extends Omit<CaptionOverlayOptions, 'minFontScale' | 'maxLines'> {
    /** Tetto opzionale all'altezza della zona immagine, come frazione della larghezza canvas (0-1). L'immagine resta sempre nitida e per intero in larghezza: se supera il tetto viene ritagliata dal basso, mai zoomata sui lati. Un valore non positivo è trattato come assente. Default: nessun tetto, il canvas cresce in altezza quanto serve. */
    maxImageRatio?: number;
}

/** Specifica per {@link ImgBuilderService.buildCanvas}/`buildBlob`/`buildFile`: un solo punto
 *  d'ingresso per tutte le combinazioni stile × formato offerte dal servizio, invece di un metodo
 *  per ciascuna (`buildCanvasWithPill`, `buildBlobWithPill`, `buildFileWithPill`, `...WithCaption`,
 *  `...WithFittedCaption`...). `style` sceglie quale implementazione privata chiamare — vedi
 *  `buildPlainCanvas`/`buildPillCanvas`/`buildCaptionCanvas`/`buildFittedCaptionCanvas`. */
export type ImgBuildSpec =
    | { style: 'plain'; text: string; opts?: ImgBuildOptions }
    | { style: 'pill'; imageSrc: string | Blob; pillOpts: PillOverlayOptions; imgOpts?: ImageCanvasOptions }
    | { style: 'caption'; imageSrc: string | Blob; captionOpts: CaptionOverlayOptions; imgOpts?: ImageCanvasOptions }
    | { style: 'fittedCaption'; imageSrc: string | Blob; captionOpts: FittedCaptionOptions; imgOpts?: Pick<ImageCanvasOptions, 'width' | 'backdropColor'> };

// ─── Servizio ──────────────────────────────────────────────────────────────────

@Injectable({ providedIn: 'root' })
export class ImgBuilderService {
    private readonly theme = inject(AppearanceService);

    /** Falso in SSR: buildCanvas lancia se chiamato fuori dal browser. */
    private readonly isBrowser = injectIsBrowser();

    /** Dimensioni massime/minime assolute in pixel per evitare immagini aberranti. */
    private static readonly DIMENSIONE_MAX_PX = 8000;
    private static readonly DIMENSIONE_MIN_PX = 125;

    // ============================================================
    // ─── Metodi istanza (leggono i Signal del tema come default) ─
    // ============================================================

    /** Genera il canvas secondo lo `style` scelto in `spec` (solo browser, null in SSR). Un solo
     *  punto d'ingresso per tutte le combinazioni offerte dal servizio — vedi {@link ImgBuildSpec}.
     *  Le implementazioni per stile restano private: si passa sempre da qui. */
    async buildCanvas(spec: ImgBuildSpec): Promise<HTMLCanvasElement | null> {
        if (!this.isBrowser) return null;
        switch (spec.style) {
            case 'plain': return this.buildPlainCanvas(spec.text, spec.opts);
            case 'pill': return this.buildPillCanvas(spec.imageSrc, spec.pillOpts, spec.imgOpts);
            case 'caption': return this.buildCaptionCanvas(spec.imageSrc, spec.captionOpts, spec.imgOpts);
            case 'fittedCaption': return this.buildFittedCaptionCanvas(spec.imageSrc, spec.captionOpts, spec.imgOpts);
        }
    }

    /** Come `buildCanvas`, ma restituisce direttamente un Blob WebP (utile per download o
     *  condivisione via Web Share API) — più leggero del PNG a parità di qualità visiva, supportato
     *  da `canvas.toBlob` in tutti i browser rilevanti (incluso Safari/iOS dal 2020). */
    async buildBlob(spec: ImgBuildSpec): Promise<Blob | null> {
        const canvas = await this.buildCanvas(spec);
        if (!canvas) return null;
        return new Promise(resolve => canvas.toBlob(resolve, 'image/webp'));
    }

    /** Come `buildCanvas`, ma restituisce direttamente un File WebP pronto per un FormData o upload. */
    async buildFile(spec: ImgBuildSpec, filename = 'immagine.webp'): Promise<File | null> {
        const blob = await this.buildBlob(spec);
        return blob ? new File([blob], filename, { type: 'image/webp' }) : null;
    }

    // ── Implementazioni per stile — private: sempre da buildCanvas/buildBlob/buildFile ─────────

    private async buildPlainCanvas(text: string, opts: ImgBuildOptions = {}): Promise<HTMLCanvasElement> {
        const r = this.resolveOptions(opts);
        await ImgBuilderService.loadFonts(r.fontFamily);
        const font = cssFont(r.fontFamily);
        const measureCtx = document.createElement('canvas').getContext('2d')!;
        const { ops, width, height } = ImgBuilderService.layoutPlain(text, r, measureWith(measureCtx, font));

        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(width);
        canvas.height = Math.ceil(height);
        paintOps(canvas.getContext('2d')!, ops, font);
        return canvas;
    }

    /** Sovrappone un badge/pill di testo a un'immagine esistente. */
    private async buildPillCanvas(
        imageSrc: string | Blob,
        pillOpts: PillOverlayOptions,
        imgOpts: ImageCanvasOptions = {},
    ): Promise<HTMLCanvasElement> {
        const fontFamily = pillOpts.fontFamily ?? bodyStack(ContestoSito.config.fonts);
        await ImgBuilderService.loadFonts(fontFamily);
        const { baseImg, width, height, canvas, ctx } = await this.prepareBaseCanvas(imageSrc, imgOpts);

        const bgColor = pillOpts.bgColor ?? this.roleColors(pillOpts.colorRole)[0];
        ImgBuilderService.drawImageBackground(ctx, baseImg, width, height, imgOpts, imgOpts.backdropColor ?? bgColor);

        const font = cssFont(fontFamily);
        const measureFn = measureWith(ctx, font);

        const margin = pillOpts.margin ?? 24;
        const corner = pillOpts.corner ?? 'bottom-left';
        const maxWidth = pillOpts.maxWidth ?? (width - margin * 2);
        const basePill = { ...pillOpts, bgColor, maxWidth, measureFn };

        // Probe per calcolare le dimensioni del pill, poi calcolo coordinate effettive
        const probe = ImgBuilderService.buildPill({ ...basePill, x: 0, y: 0 });
        const x = corner.endsWith('right') ? width - margin - probe.width : margin;
        const y = corner.startsWith('bottom') ? height - margin - probe.height : margin;

        paintOps(ctx, ImgBuilderService.buildPill({ ...basePill, x, y }).ops, font);
        return canvas;
    }

    /** Sovrappone una caption (scrim + testo) a un'immagine esistente. */
    private async buildCaptionCanvas(
        imageSrc: string | Blob,
        captionOpts: CaptionOverlayOptions,
        imgOpts: ImageCanvasOptions = {},
    ): Promise<HTMLCanvasElement> {
        const fontFamily = captionOpts.fontFamily ?? bodyStack(ContestoSito.config.fonts);
        await ImgBuilderService.loadFonts(fontFamily);
        const { baseImg, width, height, canvas, ctx } = await this.prepareBaseCanvas(imageSrc, imgOpts);

        const scrimColor = captionOpts.scrimColor ?? this.roleColors(captionOpts.colorRole)[0];
        ImgBuilderService.drawImageBackground(ctx, baseImg, width, height, imgOpts, imgOpts.backdropColor ?? scrimColor);

        const font = cssFont(fontFamily);
        const { ops } = ImgBuilderService.buildCaption({ ...captionOpts, canvasW: width, canvasH: height, scrimColor, measureFn: measureWith(ctx, font) });
        paintOps(ctx, ops, font);
        return canvas;
    }

    /** Come `buildCaptionCanvas`, ma calcola da sé l'altezza della fascia testo (dal contenuto reale, mai troncato) e la compone SOTTO l'immagine invece di sovrapporla. L'immagine resta sempre nitida, a piena larghezza e per intero (salvo `maxImageRatio`, che ritaglia solo il fondo). Passaggio verso il testo: dissolvenza, non riga netta. */
    private async buildFittedCaptionCanvas(
        imageSrc: string | Blob,
        captionOpts: FittedCaptionOptions,
        imgOpts: Pick<ImageCanvasOptions, 'width' | 'backdropColor'> = {},
    ): Promise<HTMLCanvasElement> {
        const width = imgOpts.width ?? 1200;
        const fontSize = captionOpts.fontSize ?? Math.round(width * 0.04);
        const fontFamily = captionOpts.fontFamily ?? bodyStack(ContestoSito.config.fonts);
        await ImgBuilderService.loadFonts(fontFamily);
        const font = cssFont(fontFamily);
        const lineHeight = captionOpts.lineHeight ?? 1.3;
        const paddingH = captionOpts.paddingH ?? Math.round(fontSize * ImgBuilderService.CAPTION_PAD_H_RATIO);
        const paddingV = captionOpts.paddingV ?? Math.round(fontSize * ImgBuilderService.CAPTION_PAD_V_RATIO);
        // ctx di sola misura: measureText dipende solo dal font impostato su ctx, non dalle
        // dimensioni del canvas — stessa identica misura che darebbe il ctx (canvas diverso,
        // stesso font) che disegna il risultato più sotto, quindi nessuno scarto da coprire.
        const measureCtx = document.createElement('canvas').getContext('2d')!;
        const measureFn = measureWith(measureCtx, font);

        // Altezza della fascia testo dal solo contenuto — nessun tetto arbitrario: non condivide
        // più il canvas con l'immagine, non le serve lasciarle margine. Stesso percorso che
        // `buildCaption` usa per il blocco titolo (fitTextBlocks, altezza infinita, scala 1: mai
        // troncato), sincronizzati per costruzione, non per copia-incolla della formula.
        const maxTextW = width - paddingH * 2;
        const { lines, blockHeight } = ImgBuilderService.fitTextBlocks(
            [{ text: ImgBuilderService.normalizeWhitespace(captionOpts.text), baseFontSize: fontSize, lineHeight, maxLines: Infinity, bold: true }],
            maxTextW, Number.POSITIVE_INFINITY, 0, { minScale: 1, measureFn },
        ).blocks[0];
        const subtitleFontSize = captionOpts.subtitleFontSize ?? Math.round(fontSize * 0.55);
        const subtitleGap = Math.round(paddingV * ImgBuilderService.PILL_SUBTITLE_GAP_RATIO);
        const contentHeight = blockHeight + (captionOpts.subtitle ? subtitleGap + subtitleFontSize : 0);
        const textZoneH = Math.ceil(contentHeight + paddingV * 2);
        const maxLines = lines.length;

        const baseImg = await ImgBuilderService.loadImage(imageSrc);
        const naturalH = Math.round(width / (baseImg.naturalWidth / baseImg.naturalHeight));
        // Nessun tetto di default: l'immagine è mostrata per intero (il canvas si allunga per
        // contenerla) a prescindere da quanto testo segue sotto. `maxImageRatio` resta un limite
        // opt-in per chi vuole esplicitamente contenere l'altezza della zona immagine. Il
        // DIMENSIONE_MAX_PX è solo una rete di sicurezza contro canvas aberranti (es. un'immagine
        // fotografata in verticale strettissima), non un tetto di design come lo era 0.6 di default.
        const imageZoneH = captionOpts.maxImageRatio != null && captionOpts.maxImageRatio > 0
            ? Math.min(naturalH, Math.round(width * captionOpts.maxImageRatio))
            : Math.min(naturalH, ImgBuilderService.DIMENSIONE_MAX_PX);

        const canvasH = imageZoneH + textZoneH;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = canvasH;
        const ctx = canvas.getContext('2d')!;

        // Stesso drawImageBackground di 'pill'/'caption' — solo con fit: 'cropTop' invece del
        // 'cover' di default: un unico framework di compositing per tutto il servizio, non due
        // percorsi paralleli. Il riempimento iniziale che fa da sé (backdropColor) resta qui solo
        // di sicurezza: 'cropTop' su una zona alta al più quanto l'immagine (vedi imageZoneH sopra)
        // la riempie sempre per intero, non lascia mai margini da coprire.
        const scrimColor = captionOpts.scrimColor ?? this.roleColors(captionOpts.colorRole)[0];
        ImgBuilderService.drawImageBackground(ctx, baseImg, width, imageZoneH, { fit: 'cropTop' }, imgOpts.backdropColor ?? scrimColor);

        const { ops } = ImgBuilderService.buildCaption({
            ...captionOpts, canvasW: width, canvasH, scrimColor, measureFn, fontSize, maxLines,
        });
        paintOps(ctx, ops, font);

        return canvas;
    }

    /** Risolve il `colorRole` nel colore del tema. Default (nessun `colorRole`) = brand puro
     *  (`colorTema`), allineato alle og:image; `primary` è il colore delle azioni, che può differire dal brand. */
    private roleColors(colorRole?: 'primary' | 'secondary'): [string, string] {
        if (colorRole === 'secondary') return [this.theme.colorSecondary(), this.theme.colorSecondaryText()];
        if (colorRole === 'primary') return [this.theme.colorPrimary(), this.theme.colorPrimaryText()];
        return [this.theme.colorTema(), this.theme.colorTemaText()];
    }

    private async prepareBaseCanvas(imageSrc: string | Blob, imgOpts: ImageCanvasOptions) {
        const baseImg = await ImgBuilderService.loadImage(imageSrc);
        const naturalRatio = baseImg.naturalWidth / baseImg.naturalHeight;
        let width = imgOpts.width;
        let height = imgOpts.height;
        if (width && !height) height = Math.round(width / naturalRatio);
        else if (height && !width) width = Math.round(height * naturalRatio);
        else if (!width || !height) { width = baseImg.naturalWidth; height = baseImg.naturalHeight; }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d')!;
        return { baseImg, width, height, canvas, ctx };
    }

    /** Risolve le opzioni con i valori correnti del tema. */
    private resolveOptions(opts: ImgBuildOptions): ImgBuildResolved {
        const [roleBg, roleText] = this.roleColors(opts.colorRole);
        return {
            bgColor: opts.bgColor ?? roleBg,
            textColor: opts.textColor ?? roleText,
            fontSize: opts.fontSize ?? 40,
            // opts.fontFamily è una voce di SystemFont: va risolta nello stack CSS reale,
            // altrimenti il canvas riceve la chiave (es. "Roboto") invece del font stack.
            fontFamily: opts.fontFamily ? systemFontWebStack(opts.fontFamily) : bodyStack(ContestoSito.config.fonts),
            ratio: opts.ratio ?? '4:3',
            maxWidth: opts.maxWidth ?? 1000,
            lineHeight: opts.lineHeight ?? 1.4,
            renderMode: opts.renderMode ?? 'wrap',
            minFontScale: opts.minFontScale ?? 0.5,
            maxLines: opts.maxLines ?? 6,
        };
    }

    /** Aspetta i font di `stack` (regular e grassetto) prima di misurare e disegnare: il canvas non li aspetta da sé, e
     *  con un `@font-face` non ancora scaricato misurerebbe e disegnerebbe il font di ripiego. Un font che non arriva
     *  non blocca l'immagine: si disegna col ripiego dello stack. */
    private static async loadFonts(stack: string): Promise<void> {
        if (typeof document === 'undefined' || !document.fonts) return;
        await Promise.all(([400, 700] as const).map(weight => document.fonts.load(`${weight} 40px ${stack}`))).catch(() => undefined);
    }

    // ─── API STATICA — pura, SSR-safe, zero Signal/this/DOM: tutti i parametri passati
    // esplicitamente dal chiamante ────────────────────────────────────────────────────

    /** Calcola font-size e wrapping per adattare blocchi di testo all'altezza disponibile. */
    static fitTextBlocks(
        blocks: TextBlockSpec[],
        maxWidthPx: number,
        availableHeight: number,
        gap: number,
        opts: FitOptions = {},
    ): FitResult {
        const minScale = opts.minScale ?? 0.6;
        const step = opts.step ?? 0.05;
        const measure = opts.measureFn ?? ((t: string, fs: number) => t.length * fs * 0.55);

        const compute = (scale: number, truncate: boolean): { blocks: FittedBlock[]; textHeight: number } => {
            const fitted = blocks.map(b => {
                const fontSize = Math.max(1, Math.round(b.baseFontSize * scale));
                const lineStep = fontSize * b.lineHeight;
                const lines = ImgBuilderService.wrapText(
                    b.text, maxWidthPx, fontSize,
                    (t: string) => measure(t, fontSize, b.bold ?? false),
                    truncate ? b.maxLines : undefined,
                );
                const blockHeight = fontSize + (lines.length - 1) * lineStep;
                return { fontSize, lines, lineStep, blockHeight };
            });
            const textHeight = fitted.reduce((sum, f) => sum + f.blockHeight, 0)
                + gap * Math.max(0, fitted.length - 1);
            return { blocks: fitted, textHeight };
        };

        // Shrink-to-fit: riduce la scala finché il testo entra in altezza
        for (let scale = 1; scale >= minScale - 1e-9; scale -= step) {
            const c = compute(scale, false);
            if (c.textHeight <= availableHeight) {
                return { scale, blocks: c.blocks, textHeight: c.textHeight, truncated: false };
            }
        }
        // Fallback: scala piena e troncamento a maxLines
        const c = compute(1, true);
        return { scale: 1, blocks: c.blocks, textHeight: c.textHeight, truncated: true };
    }

    /** Padding orizzontale del pill come frazione di fontSize. */
    static readonly PILL_PAD_H_RATIO = 0.85;
    /** Padding verticale del pill come frazione di fontSize. */
    static readonly PILL_PAD_V_RATIO = 0.45;
    /** Gap tra testo principale e subline come frazione di paddingV. */
    static readonly PILL_SUBTITLE_GAP_RATIO = 0.4;
    /** Offset dalla cima del font-box alla baseline tipografica. */
    static readonly PILL_BASELINE_OFFSET_RATIO = 0.8;

    /** Impagina un pill/badge arrotondato: testo in grassetto (fino a `maxLines` righe) e subline opzionale. */
    static buildPill(opts: PillOptions): PillResult {
        const fontSize = opts.fontSize ?? 40;
        const subtitleFontSize = opts.subtitleFontSize ?? Math.round(fontSize * 0.55);
        const lineHeight = opts.lineHeight ?? 1.3;
        const maxLines = opts.maxLines ?? 3;
        const hPadL = opts.hPadL ?? Math.round(fontSize * this.PILL_PAD_H_RATIO);
        const hPadR = opts.hPadR ?? Math.round(fontSize * this.PILL_PAD_H_RATIO);
        const vPad = opts.vPad ?? Math.round(fontSize * this.PILL_PAD_V_RATIO);
        const fillOpacity = opts.fillOpacity ?? 1;
        const measure = opts.measureFn ?? ((t: string, fs: number) => t.length * fs * 0.55);

        const textColor = ImgBuilderService.getReadableTextColor(opts.bgColor);
        const mutedTextColor = ImgBuilderService.mutedTextColor(textColor, opts.bgColor);
        const lineStep = fontSize * lineHeight;
        const maxTextW = opts.maxWidth - hPadL - hPadR;

        const maxTextHeight = fontSize + (maxLines - 1) * lineStep;
        const lines = ImgBuilderService.fitTextBlocks(
            [{ text: opts.text, baseFontSize: fontSize, lineHeight, maxLines, bold: true }],
            maxTextW, maxTextHeight, 0, { minScale: 1, measureFn: measure },
        ).blocks[0].lines;

        const longestLineW = Math.max(...lines.map(l => measure(l, fontSize, true)));
        const blockHeight = fontSize + (lines.length - 1) * lineStep;

        const hasSubtitle = !!opts.subtitle;
        const subtitleLine = hasSubtitle
            ? ImgBuilderService.wrapText(opts.subtitle!, maxTextW, subtitleFontSize, (t: string) => measure(t, subtitleFontSize, false), 1)[0]
            : '';
        const subtitleLineW = hasSubtitle ? measure(subtitleLine, subtitleFontSize, false) : 0;
        const subtitleGap = Math.round(vPad * this.PILL_SUBTITLE_GAP_RATIO);

        const contentHeight = blockHeight + (hasSubtitle ? subtitleGap + subtitleFontSize : 0);
        const height = Math.round(contentHeight + vPad * 2);
        const width = Math.max(0, Math.round(Math.min(Math.max(longestLineW, subtitleLineW) + hPadL + hPadR, opts.maxWidth)));

        const y = opts.anchorCenterY !== undefined ? Math.round(opts.anchorCenterY - height / 2) : Math.round(opts.y ?? 0);
        const radius = Math.round(Math.min(height / 2, fontSize / 2 + vPad));

        const textX = opts.x + hPadL;
        const contentTop = y + (height - contentHeight) / 2;
        const firstBaselineY = contentTop + fontSize * this.PILL_BASELINE_OFFSET_RATIO;

        const ops: DrawOp[] = [
            { kind: 'rect', x: opts.x, y, w: width, h: height, radius, fill: opts.bgColor, opacity: fillOpacity },
            ...lines.map((line, i): DrawOp => ({
                kind: 'text', x: textX, y: firstBaselineY + i * lineStep, text: line, size: fontSize, weight: 700,
                color: textColor, align: 'left', baseline: 'alphabetic',
            })),
        ];
        if (hasSubtitle) {
            const subtitleBaselineY = contentTop + blockHeight + subtitleGap + subtitleFontSize * this.PILL_BASELINE_OFFSET_RATIO;
            ops.push({
                kind: 'text', x: textX, y: subtitleBaselineY, text: subtitleLine, size: subtitleFontSize, weight: 400,
                color: mutedTextColor, align: 'left', baseline: 'alphabetic',
            });
        }

        return { ops, width, height, y };
    }

    /** Righe massime di default per la caption. */
    static readonly MAX_CAPTION_LINES = 4;

    /** Frazione massima di canvasH che buildCaption riserva al testo del titolo prima di
     *  ricorrere allo shrink-to-fit (poi, sotto `minFontScale`, al troncamento con ellissi). */
    static readonly CAPTION_MAX_TEXT_HEIGHT_RATIO = 0.6;

    /** Padding orizzontale della caption (multiplo di fontSize).
     *  1.25x garantisce una safe-zone visibile per non incollare il testo shrink-to-fit ai bordi. */
    static readonly CAPTION_PAD_H_RATIO = 1.25;
    /** Padding verticale della caption (multiplo di fontSize). */
    static readonly CAPTION_PAD_V_RATIO = 0.75;

    /** Impagina una caption: fascia scrim piena con sfumatura verso l'immagine, titolo centrato e subline opzionale. */
    static buildCaption(opts: CaptionOptions): { ops: DrawOp[] } {
        const { canvasW, canvasH } = opts;
        const position = opts.position ?? 'bottom';
        const scrimColor = opts.scrimColor ?? '#000000';
        const scrimOpacity = opts.scrimOpacity ?? 1;
        const fadeRatio = opts.fadeRatio ?? 0.12;
        const fontSize = opts.fontSize ?? Math.round(canvasH * 0.09);
        const subtitleFontSize = opts.subtitleFontSize ?? Math.round(fontSize * 0.55);
        const lineHeight = opts.lineHeight ?? 1.3;
        const maxLines = opts.maxLines ?? this.MAX_CAPTION_LINES;
        const paddingH = opts.paddingH ?? Math.round(fontSize * this.CAPTION_PAD_H_RATIO);
        const paddingV = opts.paddingV ?? Math.round(fontSize * this.CAPTION_PAD_V_RATIO);
        const measure = opts.measureFn ?? ((t: string, fs: number) => t.length * fs * 0.55);

        const textColor = ImgBuilderService.getReadableTextColor(scrimColor);
        const mutedTextColor = ImgBuilderService.mutedTextColor(textColor, scrimColor);
        const lineStep = fontSize * lineHeight;

        const maxTextW = canvasW - paddingH * 2;
        const maxTextHeight = Math.min(canvasH * this.CAPTION_MAX_TEXT_HEIGHT_RATIO, fontSize + (maxLines - 1) * lineStep);
        const titleFit = ImgBuilderService.fitTextBlocks(
            [{ text: opts.text, baseFontSize: fontSize, lineHeight, maxLines, bold: true }],
            maxTextW, maxTextHeight, 0, { minScale: opts.minFontScale ?? 0.5, measureFn: measure },
        ).blocks[0];
        const { lines, fontSize: titleFontSize, lineStep: titleLineStep, blockHeight } = titleFit;

        const hasSubtitle = !!opts.subtitle;
        const subtitleLine = hasSubtitle
            ? ImgBuilderService.wrapText(opts.subtitle!, maxTextW, subtitleFontSize, (t: string) => measure(t, subtitleFontSize, false), 1)[0]
            : '';
        const subtitleGap = Math.round(paddingV * ImgBuilderService.PILL_SUBTITLE_GAP_RATIO);
        const contentHeight = blockHeight + (hasSubtitle ? subtitleGap + subtitleFontSize : 0);

        const flatH = Math.min(Math.round(contentHeight + paddingV * 2), canvasH);
        const fadeH = Math.round(canvasH * fadeRatio);

        const fade = (y: number, from: number, to: number): DrawOp =>
            ({ kind: 'fade', x: 0, y, w: canvasW, h: fadeH, color: scrimColor, from, to });

        let flatY: number;
        const ops: DrawOp[] = [];
        if (position === 'top') {
            flatY = 0;
            ops.push(fade(flatH, scrimOpacity, 0));
        } else if (position === 'center') {
            flatY = Math.round((canvasH - flatH) / 2);
            ops.push(fade(flatY - fadeH, 0, scrimOpacity), fade(flatY + flatH, scrimOpacity, 0));
        } else { // 'bottom'
            flatY = canvasH - flatH;
            ops.push(fade(flatY - fadeH, 0, scrimOpacity));
        }
        ops.push({ kind: 'rect', x: 0, y: flatY, w: canvasW, h: flatH, fill: scrimColor, opacity: scrimOpacity });

        const centerX = canvasW / 2;
        const contentTop = flatY + (flatH - contentHeight) / 2;
        const firstBaselineY = contentTop + titleFontSize * this.PILL_BASELINE_OFFSET_RATIO;
        lines.forEach((line, i) => ops.push({
            kind: 'text', x: centerX, y: firstBaselineY + i * titleLineStep, text: line, size: titleFontSize, weight: 700,
            color: textColor, align: 'center', baseline: 'alphabetic',
        }));
        if (hasSubtitle) {
            const subtitleBaselineY = contentTop + blockHeight + subtitleGap + subtitleFontSize * this.PILL_BASELINE_OFFSET_RATIO;
            ops.push({
                kind: 'text', x: centerX, y: subtitleBaselineY, text: subtitleLine, size: subtitleFontSize, weight: 400,
                color: mutedTextColor, align: 'center', baseline: 'alphabetic',
            });
        }

        return { ops };
    }

    /** Impagina l'immagine di solo testo (stile `plain`) secondo `renderMode`. `measureFn` misura nel font che disegnerà;
     *  assente, una stima. */
    static layoutPlain(text: string, r: ImgBuildResolved, measureFn?: MeasureFn): { ops: DrawOp[]; width: number; height: number } {
        const { bgColor, textColor, ratio, maxWidth, lineHeight, renderMode } = r;

        // Il testo è disegnato in grassetto: si misura in grassetto.
        const boldMeasure = measureFn ? (t: string, fontSizePx: number) => measureFn(t, fontSizePx, true) : undefined;

        // Il padding è proporzionale al font base: testi grandi hanno margini grandi.
        const paddingPx = r.fontSize * 2;
        const targetRatio = ImgBuilderService.parseRatio(ratio);
        const normalizedText = ImgBuilderService.normalizeWhitespace(text);

        let finalWidth: number;
        let finalHeight: number;
        let lines: string[];
        // Font effettivamente renderizzato: pari al base, tranne in 'fit' dove può ridursi.
        let fontSize = r.fontSize;

        // Misura "baked" al font base, per le modalità che non scalano il testo.
        const bakedMeasure = boldMeasure ? (t: string) => boldMeasure(t, r.fontSize) : undefined;
        const measure = bakedMeasure ?? ((t: string) => ImgBuilderService.approxTextWidth(t, r.fontSize));

        if (renderMode === 'exactInLine') {
            // ── Nessun wrap: il contenuto guida le dimensioni ─────────────────────
            lines = normalizedText.split('\n').map(l => l.trim() || ' ');

            const larghezzaMassimaTestoPx = Math.max(...lines.map(l => measure(l)));
            const contentW = larghezzaMassimaTestoPx + paddingPx * 2;
            const contentH = lines.length * (fontSize * lineHeight) + paddingPx * 2;

            if (contentW / contentH > targetRatio) {
                finalWidth = contentW;
                finalHeight = contentW / targetRatio;
            } else {
                finalHeight = contentH;
                finalWidth = contentH * targetRatio;
            }

        } else if (renderMode === 'wrap') {
            // ── Larghezza fissa a maxWidth, altezza segue il contenuto ────────────
            const larghezzaDisponibilePx = maxWidth - paddingPx * 2;
            lines = ImgBuilderService.wrapText(normalizedText, larghezzaDisponibilePx, fontSize, bakedMeasure);

            const altezzaTotaleTestoPx = lines.length * (fontSize * lineHeight);
            finalWidth = maxWidth;
            finalHeight = Math.max(altezzaTotaleTestoPx + paddingPx * 2, finalWidth / targetRatio);

        } else if (renderMode === 'fixedRatio') {
            // ── fixedRatio: il ratio comanda, margini dinamici, ri-wrapping ───────
            let larghezza = maxWidth;
            let padding = larghezza * 0.05;
            lines = ImgBuilderService.wrapText(normalizedText, larghezza - padding * 2, fontSize, bakedMeasure);

            let altezza = lines.length * (fontSize * lineHeight) + padding * 2;
            if (larghezza / altezza < targetRatio) {
                larghezza = altezza * targetRatio;
                padding = larghezza * 0.05;
                lines = ImgBuilderService.wrapText(normalizedText, larghezza - padding * 2, fontSize, bakedMeasure);
                altezza = lines.length * (fontSize * lineHeight) + padding * 2;
                if (larghezza / altezza > targetRatio) {
                    altezza = larghezza / targetRatio;
                }
            } else {
                altezza = larghezza / targetRatio;
            }

            finalWidth = larghezza;
            finalHeight = altezza;

        } else {
            // ── 'fit': box FISSO, il testo viene rimpicciolito (shrink-to-fit) per entrare ──
            finalWidth = maxWidth;
            finalHeight = maxWidth / targetRatio;
            const fit = ImgBuilderService.fitTextBlocks(
                [{ text: normalizedText, baseFontSize: r.fontSize, lineHeight, maxLines: r.maxLines, bold: true }],
                finalWidth - paddingPx * 2,
                finalHeight - paddingPx * 2,
                0,
                { minScale: r.minFontScale, measureFn },
            );
            lines = fit.blocks[0].lines;
            fontSize = fit.blocks[0].fontSize;
        }

        // Clamp finale: evita dimensioni fuori controllo per testi molto lunghi o molto corti
        finalWidth = Math.min(Math.max(Math.ceil(finalWidth), ImgBuilderService.DIMENSIONE_MIN_PX), ImgBuilderService.DIMENSIONE_MAX_PX);
        finalHeight = Math.min(Math.max(Math.ceil(finalHeight), ImgBuilderService.DIMENSIONE_MIN_PX), ImgBuilderService.DIMENSIONE_MAX_PX);

        // Posizionamento verticale del blocco testo al centro del canvas
        const altezzaRigaPx = fontSize * lineHeight;
        const altezzaBloccoTestoPx = lines.length * altezzaRigaPx;
        const centraleX = finalWidth / 2;
        const primaRigaY = (finalHeight - altezzaBloccoTestoPx) / 2 + altezzaRigaPx / 2;

        const ops: DrawOp[] = [
            { kind: 'rect', x: 0, y: 0, w: finalWidth, h: finalHeight, fill: bgColor },
            ...lines.map((riga, i): DrawOp => ({
                kind: 'text', x: centraleX, y: primaRigaY + i * altezzaRigaPx, text: riga, size: fontSize, weight: 700,
                color: textColor, align: 'center', baseline: 'middle',
            })),
        ];
        return { ops, width: finalWidth, height: finalHeight };
    }

    /** Calcola il contrasto ottimale per il colore del testo (AppearanceService). */
    static getReadableTextColor(bgHex: string): '#000000' | '#ffffff' {
        return AppearanceService.getReadableTextColor(bgHex);
    }

    /** Calcola un colore di testo attenuato preservando il contrasto minimo garantito. */
    static mutedTextColor(fgHex: string, bgHex: string, targetOpacity = 0.75, minContrast = 5.5): string {
        for (let opacity = targetOpacity; opacity <= 1; opacity += 0.05) {
            const candidate = AppearanceService.mixHexColors(fgHex, bgHex, 1 - opacity);
            if (AppearanceService.calcContrastRatio(candidate, bgHex) >= minContrast) return candidate;
        }
        return fgHex;
    }

    // ── Helper privati statici ─────────────────────────────────────────────────

    /** Carica un'immagine da URL o Blob in un elemento Image. */
    private static loadImage(src: string | Blob): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const objectUrl = typeof src !== 'string' ? URL.createObjectURL(src) : null;
            const finalSrc = objectUrl ?? (src as string);
            const img = new Image();
            if (typeof src === 'string' && /^https?:\/\//.test(src)) img.crossOrigin = 'anonymous';
            img.onload = () => { if (objectUrl) URL.revokeObjectURL(objectUrl); resolve(img); };
            img.onerror = () => { if (objectUrl) URL.revokeObjectURL(objectUrl); reject(new Error('Caricamento immagine fallito')); };
            img.src = finalSrc;
        });
    }

    /** Disegna l'immagine nel riquadro target adattando le proporzioni. 'cropTop' riempie sempre
     *  la larghezza intera e ritaglia dal basso se l'altezza naturale supera `targetH` — MAI
     *  zoomata sui lati (a differenza di 'cover', che dovendo riempire anche l'eccesso di altezza
     *  ritaglierebbe i lati di un'immagine larga) e MAI deformata: quello che il chiamante ha
     *  caricato è quello che si vede, al più più basso. Se l'immagine è già più bassa di
     *  `targetH`, nessun ritaglio — nessun padding aggiunto sotto: chi chiama dimensiona la
     *  propria zona di conseguenza (vedi `buildFittedCaptionCanvas`). */
    private static drawImageFit(ctx: CanvasRenderingContext2D, img: HTMLImageElement, targetW: number, targetH: number, fit: 'cover' | 'contain' | 'cropTop'): void {
        const srcRatio = img.naturalWidth / img.naturalHeight;
        const targetRatio = targetW / targetH;
        if (fit === 'cover') {
            let sw = img.naturalWidth, sh = img.naturalHeight;
            if (srcRatio > targetRatio) { sw = sh * targetRatio; } else { sh = sw / targetRatio; }
            const sx = (img.naturalWidth - sw) / 2;
            const sy = (img.naturalHeight - sh) / 2;
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
        } else if (fit === 'contain') {
            let dw = targetW, dh = targetW / srcRatio;
            if (dh > targetH) { dh = targetH; dw = targetH * srcRatio; }
            const dx = (targetW - dw) / 2;
            const dy = (targetH - dh) / 2;
            ctx.drawImage(img, dx, dy, dw, dh);
        } else {
            const scale = targetW / img.naturalWidth;
            const sh = Math.min(img.naturalHeight, targetH / scale);
            ctx.drawImage(img, 0, 0, img.naturalWidth, sh, 0, 0, targetW, sh * scale);
        }
    }

    /** Raggio di blur proporzionale per lo sfondo sfocato. */
    private static readonly BLURRED_BG_RATIO = 0.025;

    /** Disegna lo sfondo dell'immagine secondo le opzioni specificate. */
    private static drawImageBackground(ctx: CanvasRenderingContext2D, img: HTMLImageElement, targetW: number, targetH: number, opts: ImageCanvasOptions, backdropColor: string): void {
        ctx.fillStyle = backdropColor;
        ctx.fillRect(0, 0, targetW, targetH);

        if ((opts.background ?? 'direct') === 'direct') {
            ImgBuilderService.drawImageFit(ctx, img, targetW, targetH, opts.fit ?? 'cover');
            return;
        }

        const blurPx = Math.max(1, Math.round(Math.min(targetW, targetH) * ImgBuilderService.BLURRED_BG_RATIO));
        ctx.save();
        ctx.filter = `blur(${blurPx}px)`;
        ImgBuilderService.drawImageFit(ctx, img, targetW, targetH, 'cover');
        ctx.restore();

        const foreground = opts.foreground ?? 'contain';
        if (foreground === 'none') return;

        if (foreground === 'contain') {
            ImgBuilderService.drawImageFit(ctx, img, targetW, targetH, 'contain');
            return;
        }

        const maxInsetH = Math.round(targetH * (opts.insetHeightRatio ?? 0.5));
        const srcRatio = img.naturalWidth / img.naturalHeight;
        let insetW = maxInsetH * srcRatio;
        let insetH = maxInsetH;
        if (insetW > targetW) { insetW = targetW; insetH = insetW / srcRatio; }
        const dx = Math.round((targetW - insetW) / 2);
        ctx.drawImage(img, dx, 0, insetW, insetH);
    }

    /** Converte la stringa ratio (es. '16:9') in valore decimale (fallback 4/3). */
    private static parseRatio(ratio: string): number {
        const match = /^(\d+):(\d+)$/.exec(ratio);
        if (!match) return 4 / 3;
        const denominatore = Number(match[2]);
        return denominatore === 0 ? 4 / 3 : Number(match[1]) / denominatore;
    }

    /** Spezza il testo in righe entro maxWidthPx. */
    static wrapText(text: string, maxWidthPx: number, fontSizePx: number, measureFn?: (t: string) => number, maxLines?: number): string[] {
        const measure = measureFn ?? ((t: string) => t.length * fontSizePx * 0.55);

        const righe = text.split('\n').flatMap(paragrafo => {
            const p = paragrafo.trim();
            // Riga vuota → spazio singolo per preservare la spaziatura verticale
            if (!p) return [' '];

            const parole: string[] = p.split(/\s+/);
            const righe: string[] = [];
            let rigaCorrente = '';

            for (const parola of parole) {
                // Parola più lunga della riga: spezzala grafema per grafema (mai a metà di un'emoji composta o di una bandiera)
                if (measure(parola) > maxWidthPx) {
                    if (rigaCorrente) { righe.push(rigaCorrente); rigaCorrente = ''; }
                    for (const char of ImgBuilderService.graphemes(parola)) {
                        const candidato = rigaCorrente ? rigaCorrente + char : char;
                        if (measure(candidato) > maxWidthPx && rigaCorrente) {
                            righe.push(rigaCorrente);
                            rigaCorrente = char;
                        } else {
                            rigaCorrente = candidato;
                        }
                    }
                    continue;
                }
                // Prima parola della riga corrente
                if (!rigaCorrente) { rigaCorrente = parola; continue; }
                // La parola ci sta: aggiungila alla riga corrente
                const candidato = rigaCorrente + ' ' + parola;
                if (measure(candidato) <= maxWidthPx) {
                    rigaCorrente = candidato;
                } else {
                    // Non ci sta: chiudi la riga corrente e inizia una nuova
                    righe.push(rigaCorrente);
                    rigaCorrente = parola;
                }
            }
            if (rigaCorrente) righe.push(rigaCorrente);
            return righe;
        });

        // Troncamento con ellissi se supera maxLines
        if (maxLines && righe.length > maxLines) {
            const tenute = righe.slice(0, maxLines);
            const grafemi = ImgBuilderService.graphemes(tenute[maxLines - 1].trimEnd());
            let ultima = grafemi.join('');
            while (ultima && measure(ultima + '…') > maxWidthPx) {
                grafemi.pop();
                ultima = grafemi.join('').trimEnd();
            }
            tenute[maxLines - 1] = ultima + '…';
            return tenute;
        }
        return righe;
    }

    /** I grafemi di `text` (ciò che chi legge vede come un carattere: «🇮🇹», «👩🏽‍🔧», «é»). */
    private static graphemes(text: string): string[] {
        return Array.from(ImgBuilderService.graphemeSegmenter.segment(text), s => s.segment);
    }
    private static readonly graphemeSegmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

    /** Stima la larghezza in pixel di una stringa senza canvas. */
    private static approxTextWidth(text: string, fontSize: number): number {
        return text.length * fontSize * 0.55;
    }

    /** Porta il testo in NFC (`e` + accento combinante → `é`, la forma che si misura e si disegna),
     *  normalizza i ritorni a capo e comprime gli spazi multipli. */
    static normalizeWhitespace(text: string): string {
        return text
            .normalize('NFC')
            .replace(/\r\n/g, '\n')
            .split('\n')
            .map(riga => riga.replace(/\s+/g, ' ').trim())
            .join('\n');
    }
}
