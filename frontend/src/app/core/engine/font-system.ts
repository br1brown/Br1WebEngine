/** Font System (Engine): catalogo, tipi, risoluzione. La scelta vive nel design system attivo (`DesignSystemPreset.font`),
 *  come i colori: tre ruoli che sostituiscono quelli di Bootstrap (`principale` → corpo, `mono` → codice e
 *  `.font-monospace`, `titoli` → h1–h6 e `.display-*`) e font aggiuntivi per chiave, che diventano classi e variabili nel
 *  modo di Bootstrap (`.font-<chiave>`, `--bs-font-<chiave>`). Lo compila `styles/engine/bootstrap.scss` dai dati che
 *  `resolveFonts` prepara. Un solo meccanismo per ogni font: `FontChoice` è sempre self-hosted via @font-face, e le
 *  og:image disegnano lo stesso file, registrato dal server per quello che è (`server/canvas-fonts.ts`). */

/** Percorso radice dei font di sistema nel container, installati da `apk add font-roboto font-noto font-liberation font-dejavu font-opensans font-jetbrains-mono` (Dockerfile). Verificato contro il contenuto reale dei pacchetti Alpine, non un percorso indovinato. */
const FONTS_ROOT = '/usr/share/fonts';

/** Catalogo dei font di sistema — enum, non stringhe magiche. 11 voci: quasi ogni pacchetto Alpine porta famiglia Sans+Serif+Mono complete. Ammessi solo font con le 4 facce statiche regular/bold/italic/bold-italic che `SystemFontDef` richiede: un pacchetto Alpine che porta solo il font variabile (es. Nunito, Inter) non può entrare. */
export enum SystemFont {
    Roboto = 'Roboto',
    Noto = 'Noto',
    NotoSerif = 'NotoSerif',
    Liberation = 'Liberation',
    LiberationSerif = 'LiberationSerif',
    LiberationMono = 'LiberationMono',
    DejaVu = 'DejaVu',
    DejaVuSerif = 'DejaVuSerif',
    DejaVuMono = 'DejaVuMono',
    OpenSans = 'OpenSans',
    JetBrainsMono = 'JetBrainsMono',
}

const SYSTEM_FONT_VALUES: ReadonlySet<string> = new Set(Object.values(SystemFont));

/** Il font emoji a colori del container (pacchetto Alpine `font-noto-emoji`): ultimo dello stack di ogni og:image, dopo il
 *  ripiego testuale (prima, le cifre diventerebbero emoji). Verificato dal build come i file di `SYSTEM_FONTS`. */
export const EMOJI_FONT_FILE = `${FONTS_ROOT}/noto/NotoColorEmoji.ttf`;

/** True se `key` è una voce del catalogo di sistema — altrimenti è la `key` di un `CustomFontDef`
 *  di progetto (risolta da un `FontChoice` con `choiceKey()`, sotto). Un solo controllo, usato
 *  ovunque serva distinguere i due casi (risoluzione, metriche, endpoint). */
export function isSystemFont(key: string): key is SystemFont {
    return SYSTEM_FONT_VALUES.has(key);
}

/** Una variante (peso/stile) di un font — un file reale, di sistema (percorso assoluto nel
 *  container) o di progetto (nome file dentro `fonts/`, risolto altrove — vedi
 *  `CustomFontFace`). */
export interface SystemFontFace {
    /** Percorso assoluto nel container. */
    file: string;
    weight: 400 | 700;
    style: 'normal' | 'italic';
}

/** Definizione completa di un font di sistema: nome CSS, famiglia generica di
 *  fallback, e le 4 varianti regular/bold/italic/bold-italic (tutte presenti per queste 11 voci). */
export interface SystemFontDef {
    /** Nome CSS della font-family (`@font-face` nel browser). */
    family: string;
    generic: 'sans-serif' | 'serif' | 'monospace';
    faces: readonly [regular: SystemFontFace, bold: SystemFontFace, italic: SystemFontFace, boldItalic: SystemFontFace];
}

/** Il catalogo. Percorsi verificati contro il contenuto reale dei pacchetti Alpine (non
 *  indovinati) — vedi nota di testa. Aggiungerne uno: una voce qui + l'installazione nel
 *  Dockerfile (`apk add`, `FONT_PACKAGES`): il build lo verifica (`scripts/checks/system-fonts-installed.ts`). */
export const SYSTEM_FONTS: Record<SystemFont, SystemFontDef> = {
    [SystemFont.Roboto]: {
        family: 'Roboto', generic: 'sans-serif',
        faces: [
            { file: `${FONTS_ROOT}/roboto/Roboto-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/roboto/Roboto-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/roboto/Roboto-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/roboto/Roboto-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.Noto]: {
        family: 'Noto Sans', generic: 'sans-serif',
        faces: [
            { file: `${FONTS_ROOT}/noto/NotoSans-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/noto/NotoSans-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/noto/NotoSans-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/noto/NotoSans-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.NotoSerif]: {
        family: 'Noto Serif', generic: 'serif',
        faces: [
            { file: `${FONTS_ROOT}/noto/NotoSerif-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/noto/NotoSerif-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/noto/NotoSerif-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/noto/NotoSerif-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.Liberation]: {
        family: 'Liberation Sans', generic: 'sans-serif',
        faces: [
            { file: `${FONTS_ROOT}/liberation/LiberationSans-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationSans-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationSans-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/liberation/LiberationSans-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.LiberationSerif]: {
        family: 'Liberation Serif', generic: 'serif',
        faces: [
            { file: `${FONTS_ROOT}/liberation/LiberationSerif-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationSerif-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationSerif-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/liberation/LiberationSerif-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.LiberationMono]: {
        family: 'Liberation Mono', generic: 'monospace',
        faces: [
            { file: `${FONTS_ROOT}/liberation/LiberationMono-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationMono-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/liberation/LiberationMono-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/liberation/LiberationMono-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.DejaVu]: {
        family: 'DejaVu Sans', generic: 'sans-serif',
        // Regular senza suffisso, "Oblique" (non "Italic") per lo stile inclinato — convenzione
        // di naming del solo ramo Sans/Mono di DejaVu, diversa dal ramo Serif qui sotto.
        faces: [
            { file: `${FONTS_ROOT}/dejavu/DejaVuSans.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSans-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSans-Oblique.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSans-BoldOblique.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.DejaVuSerif]: {
        family: 'DejaVu Serif', generic: 'serif',
        // Qui invece "Italic" vero, non "Oblique" — DejaVu Serif ha un corsivo disegnato apposta.
        faces: [
            { file: `${FONTS_ROOT}/dejavu/DejaVuSerif.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSerif-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSerif-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSerif-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.DejaVuMono]: {
        family: 'DejaVu Sans Mono', generic: 'monospace',
        faces: [
            { file: `${FONTS_ROOT}/dejavu/DejaVuSansMono.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSansMono-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSansMono-Oblique.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/dejavu/DejaVuSansMono-BoldOblique.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.OpenSans]: {
        family: 'Open Sans', generic: 'sans-serif',
        faces: [
            { file: `${FONTS_ROOT}/opensans/OpenSans-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/opensans/OpenSans-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/opensans/OpenSans-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/opensans/OpenSans-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
    [SystemFont.JetBrainsMono]: {
        family: 'JetBrains Mono', generic: 'monospace',
        faces: [
            { file: `${FONTS_ROOT}/jetbrains-mono/JetBrainsMono-Regular.ttf`, weight: 400, style: 'normal' },
            { file: `${FONTS_ROOT}/jetbrains-mono/JetBrainsMono-Bold.ttf`, weight: 700, style: 'normal' },
            { file: `${FONTS_ROOT}/jetbrains-mono/JetBrainsMono-Italic.ttf`, weight: 400, style: 'italic' },
            { file: `${FONTS_ROOT}/jetbrains-mono/JetBrainsMono-BoldItalic.ttf`, weight: 700, style: 'italic' },
        ],
    },
};

/** Fallback emoji del browser: le emoji dell'OS di chi legge (Apple, Windows, Android/Linux). Noto Color Emoji del container
 *  resta alle og:image: servirla al browser vorrebbe dire 10 MB da scaricare. */
const EMOJI = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"';

/** Le emoji del browser come famiglie CSS: `--bs-font-emoji` e `.font-emoji` le mettono davanti al corpo del sito. */
export const EMOJI_WEB_FAMILIES = EMOJI;

type Generic = 'sans-serif' | 'serif' | 'monospace';

/** Compone uno stack CSS: famiglie + famiglia generica + fallback emoji.
 *  L'ordine è critico: mettere l'emoji PRIMA della generic-family causa rendering errato
 *  dei numeri su Safari/iOS per i font custom sprovvisti di cifre (pescano il fallback keycap
 *  dall'emoji font invece del sans-serif standard). */
const stack = (families: string, generic: Generic): string => `${families}, ${generic}, ${EMOJI}`;

/** Stack CSS di un `SystemFont` — per un consumer che vuole UN font specifico invece di un ruolo del design system
 *  (es. `ImgBuildOptions.fontFamily`, `img-builder.service.ts`). Solo BROWSER: le og:image del server registrano i file
 *  (`server/canvas-fonts.ts`). */
export function systemFontWebStack(key: SystemFont): string {
    const def = SYSTEM_FONTS[key];
    return stack(`"${def.family}"`, def.generic);
}

/** Pattern per `CustomFontDef.key`: finisce in un path URL (`/cdn-cgi/font/:key/...`) e nel nome interno del font
 *  nelle og:image — mai libero di contenere caratteri arbitrari. Validato da `validateDesignSystemPreset`. */
export const CUSTOM_FONT_KEY_PATTERN = /^[a-zA-Z0-9_-]+$/;

/** Una variante di un font caricato dal progetto — file nella cartella `fonts/` (accanto a
 *  `global-settings.json`), risolto a percorso assoluto da `server/font-paths.ts`. */
export interface CustomFontFace {
    /** Nome del file nella cartella `fonts/` (es. 'Marlboro.woff2'). */
    file: string;
    weight: 400 | 700;
    style: 'normal' | 'italic';
}

/** Font caricato dal progetto, come si scrive nel design system: in un ruolo o fra gli aggiuntivi, stesso oggetto.
 *  Il caso comune è `{ key: 'brand', faces: ['Brand.woff2'] }`. */
export interface CustomFontDef {
    /** Identità del font: finisce nell'URL dei file (`/cdn-cgi/font/<key>/…`) — vedi `CUSTOM_FONT_KEY_PATTERN`. Non può
     *  coincidere con una voce di `SystemFont` (validato): l'endpoint prova prima il catalogo di sistema. */
    key: string;
    /** Nome CSS della font-family nel `@font-face`. Facoltativo: di serie vale `key`. */
    family?: string;
    /** Almeno una faccia. Un nome di file da solo vale peso 400, stile normale; la forma `{ file, weight, style }` per
     *  le altre. Di solito basta la regular: browser e og:image sintetizzano grassetto e corsivo mancanti. Un peso e
     *  uno stile hanno un file solo (validato). */
    faces: readonly (string | CustomFontFace)[];
}

/** Un `CustomFontDef` risolto: `family` e facce in forma piena. È ciò che il resto dell'Engine legge. */
export interface CustomFont {
    key: string;
    family: string;
    faces: readonly CustomFontFace[];
}

/** Una scelta di font come si scrive nel design system: una voce di `SystemFont` o un `CustomFontDef`, scritto
 *  direttamente dove serve — mai una `string` che rimanda altrove. */
export type FontChoice = SystemFont | CustomFontDef;

/** Una scelta di font risolta (`resolveFontChoice`). */
export type ResolvedFontChoice = SystemFont | CustomFont;

/** Forma piena di una faccia: un nome di file da solo è la regular. */
function resolveFace(face: string | CustomFontFace): CustomFontFace {
    return typeof face === 'string' ? { file: face, weight: 400, style: 'normal' } : face;
}

/** `FontChoice` → `ResolvedFontChoice`: `family` di serie uguale a `key`, facce in forma piena. */
export function resolveFontChoice(choice: FontChoice): ResolvedFontChoice {
    if (typeof choice === 'string') return choice;
    return { key: choice.key, family: choice.family ?? choice.key, faces: choice.faces.map(resolveFace) };
}

/** La faccia di `faces` più vicina al peso `weight` fra quelle a stile normale (fra tutte, se
 *  nessuna è normale; a parità vince la prima). `undefined` solo su lista vuota. */
export function closestFace<F extends { weight: number; style: 'normal' | 'italic' }>(faces: readonly F[], weight: number): F | undefined {
    const normal = faces.filter(f => f.style === 'normal');
    let best: F | undefined;
    for (const face of normal.length > 0 ? normal : faces) {
        if (!best || Math.abs(face.weight - weight) < Math.abs(best.weight - weight)) best = face;
    }
    return best;
}

/** Key di una scelta — il valore dell'enum per un `SystemFont`, `.key` per un font custom. */
export function choiceKey(choice: FontChoice | ResolvedFontChoice): string {
    return typeof choice === 'string' ? choice : choice.key;
}

/** Una sorgente `@font-face` da iniettare — un file di `SystemFont` o di un font custom,
 *  sempre risolto in URL pubblico dallo stesso endpoint (`/cdn-cgi/font/:key/:index`, vedi
 *  `server/routes/system-font.ts`). */
export interface FontFaceSource {
    family: string;
    weight: 400 | 700;
    style: 'normal' | 'italic';
    url: string;
    /** Valore per `@font-face { src: url(...) format(...) }` — i font di sistema sono sempre `.ttf`
     *  (`'truetype'`), un font custom può essere `.woff2`/`.woff`/`.otf`/`.ttf` (`fontFormatFor`
     *  sotto, derivato dall'estensione REALE del file). Un `format()` sbagliato non è solo
     *  cosmetico: un browser conforme scarta la sorgente SENZA scaricarla se dichiara un formato
     *  che non supporta — hardcodare "truetype" per un file .woff2 lo romperebbe silenziosamente. */
    format: 'truetype' | 'woff2' | 'woff' | 'opentype';
}

/** Formato `@font-face` dall'estensione reale del file — vedi `FontFaceSource.format`. */
function fontFormatFor(fileName: string): FontFaceSource['format'] {
    const ext = fileName.slice(fileName.lastIndexOf('.')).toLowerCase();
    if (ext === '.woff2') return 'woff2';
    if (ext === '.woff') return 'woff';
    if (ext === '.otf') return 'opentype';
    return 'truetype';
}

/** Input di `resolveFonts`: il gruppo `font` del design system risolto. */
export interface AppFontConfig {
    /** Corpo del sito (`$font-family-base` di Bootstrap). Assente: lo stack di sistema di Bootstrap. */
    principale?: ResolvedFontChoice;
    /** Codice (`$font-family-monospace`: `code`, `pre`, `kbd`, `.font-monospace`). Assente: quello di Bootstrap. */
    mono?: ResolvedFontChoice;
    /** Titoli (`$headings-font-family` e `$display-font-family`). Assente: seguono il corpo. */
    titoli?: ResolvedFontChoice;
    /** Font aggiuntivi per chiave (camelCase): `.font-<chiave-kebab>` e `--bs-font-<chiave-kebab>`. */
    aggiuntivi: Readonly<Record<string, ResolvedFontChoice>>;
}

/** Output di `resolveFonts`: quello che i consumer (tema, ImgBuilderService, server) leggono davvero. Gli stack sono
 *  già completi (font, famiglia generica, emoji); `null` = il ruolo resta quello di Bootstrap. */
export interface ResolvedFonts {
    /** Stack del corpo, o `null`. */
    principale: string | null;
    /** Stack del codice, o `null`. */
    mono: string | null;
    /** Stack dei titoli, o `null`. */
    titoli: string | null;
    /** Stack di ogni font aggiuntivo, per chiave camelCase. */
    aggiuntivi: Readonly<Record<string, string>>;
    /** Sorgenti `@font-face` di ogni font scelto, una volta per key: per prime quelle del corpo (la faccia regular
     *  del corpo è quella da precaricare). */
    fontFaces: readonly FontFaceSource[];
    /** Ogni `SystemFont` scritto nel gruppo `font`, una volta: i soli serviti al browser e ammessi da `og.testo`. */
    systemFonts: readonly SystemFont[];
    /** Ogni font custom del sito, una volta per key: serve all'endpoint dei file, alle og:image e a `og.testo`. */
    customFonts: readonly CustomFont[];
}

/** Lo stack di sistema di Bootstrap per il corpo, quando il design system non sceglie `principale`: lo usano i consumer
 *  che non leggono il CSS (le immagini generate nel browser). */
const BOOTSTRAP_SANS_STACK = 'system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans", "Liberation Sans", Arial, sans-serif, ' + EMOJI;

/** Stack del corpo per chi non legge il CSS (le immagini generate nel browser): `principale`, o quello di Bootstrap. */
export function bodyStack(fonts: ResolvedFonts): string {
    return fonts.principale ?? BOOTSTRAP_SANS_STACK;
}

/** URL pubblico di una faccia — deve combaciare col routing di `server/routes/system-font.ts`
 *  (`/cdn-cgi/font/:key/:index`), stesso per `SystemFont` e font custom: la chiave è tutto ciò
 *  che serve per disambiguare, l'endpoint prova prima il catalogo di sistema. */
function fontFaceUrl(key: string, index: number): string {
    return `/cdn-cgi/font/${encodeURIComponent(key)}/${index}`;
}

/** Famiglia, generica e facce di una scelta. `roleGeneric` è la famiglia generica di un font custom, che non la dichiara:
 *  quella del ruolo in cui è scritto (monospace per `mono`, sans-serif altrove). */
function describe(choice: ResolvedFontChoice, roleGeneric: Generic): { family: string; generic: Generic; faces: readonly { file: string; weight: 400 | 700; style: 'normal' | 'italic' }[] } {
    if (typeof choice === 'string') {
        const def = SYSTEM_FONTS[choice];
        return { family: def.family, generic: def.generic, faces: def.faces };
    }
    return { family: choice.family, generic: roleGeneric, faces: choice.faces };
}

/** Risolve il gruppo `font` nei dati del tema. Pura: nessun accesso al filesystem — che i file dichiarati esistano
 *  davvero è compito del layer server (`canvas-fonts.ts`, che li registra all'avvio, e `system-font.ts`). */
export function resolveFonts(config: AppFontConfig): ResolvedFonts {
    const fontFaces: FontFaceSource[] = [];
    const customFonts = new Map<string, CustomFont>();
    const systemFonts: SystemFont[] = [];
    const included = new Set<string>();
    const use = (choice: ResolvedFontChoice | undefined, roleGeneric: Generic): string | null => {
        if (choice == null) return null;
        const key = choiceKey(choice);
        const { family, generic, faces } = describe(choice, roleGeneric);
        if (!included.has(key)) {
            included.add(key);
            faces.forEach((face, index) => fontFaces.push({
                family, weight: face.weight, style: face.style, url: fontFaceUrl(key, index), format: fontFormatFor(face.file),
            }));
            if (typeof choice === 'string') systemFonts.push(choice);
            else customFonts.set(key, choice);
        }
        return stack(`"${family}"`, generic);
    };
    // Il corpo per primo: la sua faccia regular è quella da precaricare (generate-statics).
    const principale = use(config.principale, 'sans-serif');
    const mono = use(config.mono, 'monospace');
    const titoli = use(config.titoli, 'sans-serif');
    const aggiuntivi = Object.fromEntries(
        Object.entries(config.aggiuntivi).map(([nome, choice]) => [nome, use(choice, 'sans-serif') as string]));
    return { principale, mono, titoli, aggiuntivi, fontFaces, systemFonts, customFonts: [...customFonts.values()] };
}
