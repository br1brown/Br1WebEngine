import { AppearanceService, type PaletteTokens } from '../../services/appearance.service';
import { buildFontFallback } from './font-fallback-metrics';
import {
    ANGOLI_TIERS, CONTENT_WIDTH_OFFSET_LG, CONTENT_WIDTH_SHELL_MAX, DENSITA_TIERS, MOVIMENTO_DURATA, OMBRA_TIERS, PULSAZIONE_TIERS,
    toKebabCaseLabel, toPascalCaseLabel,
} from '../../design-system-presets';
import type { SiteConfig } from '../../siteBuilder';
import { EMOJI_WEB_FAMILIES } from '../../font-system';

/** I campi del sito che finiscono nel tema compilato, oltre alla palette. */
type ThemeScssConfig = Pick<SiteConfig, 'aspetto' | 'fonts'>;

/** Le cinque superfici di contenuto di un tono (base, card, hover, muted, subtle). */
function surfacesOf(p: PaletteTokens, tone: 'light' | 'dark'): string[] {
    return tone === 'light'
        ? [p.colorBaseLt, p.colorSurfaceLt, p.colorSurfaceHoverLt, p.colorMutedBgLt, p.colorSubtleBgLt]
        : [p.colorBaseDk, p.colorSurfaceDk, p.colorSurfaceHoverDk, p.colorMutedBgDk, p.colorSubtleBgDk];
}

/** Motivo per cui la palette non è utilizzabile, o `null`: le cinque superfici sono collassate su un
 *  colore solo (nessun testo le distinguerebbe) — il build si ferma qui invece di compilare un sito monocromo con avvisi a raffica. */
export function paletteDegenerata(p: PaletteTokens, colorTema: string): string | null {
    for (const tone of ['light', 'dark'] as const) {
        const set = new Set(surfacesOf(p, tone));
        if (set.size > 1) continue;
        return `Tono ${tone === 'light' ? 'chiaro' : 'scuro'}: le cinque superfici coincidono (${[...set][0]}). Con il brand (colori.brand) ${colorTema} ` +
            'e queste superfici del design system nessun testo resta leggibile e la palette degenera in un colore solo: ' +
            'scegli un brand più chiaro o più scuro, un altro `colori.sfondo`, o superfici diverse da `fusione`.';
    }
    return null;
}

/** Stringa Sass tra virgolette: il contenuto esce tale e quale da `#{...}` nel CSS. */
function sassString(value: string): string {
    return `"${value.replaceAll('\\', '\\\\').replaceAll('"', '\\"')}"`;
}

function sassMap(entries: [string, string][], indent = '    '): string {
    return `(\n${entries.map(([k, v]) => `${indent}${sassString(k)}: ${v},`).join('\n')}\n${indent.slice(4)})`;
}

/** I colori di un tono, coi nomi che usano bootstrap.scss e _tokens.scss. */
function toneEntries(p: PaletteTokens, tone: 'light' | 'dark', superficieNav: 'brand' | 'body'): [string, string][] {
    const lt = tone === 'light';
    const nav = AppearanceService.resolveNavColors(p, superficieNav);
    return [
        ['primary', lt ? p.colorPrimary : p.colorPrimaryFillDk],
        ['primary-fg', lt ? p.colorPrimaryFgLt : p.colorPrimaryFgDk],
        ['secondary', lt ? p.colorSecondaryLt : p.colorSecondaryDk],
        ['link', lt ? p.colorLinkLt : p.colorLinkDk],
        ['body-bg', lt ? p.colorBaseLt : p.colorBaseDk],
        ['body-color', lt ? p.colorSurfaceTextLt : p.colorSurfaceTextDk],
        ['heading', lt ? p.colorHeadingLt : p.colorHeadingDk],
        ['emphasis', lt ? p.colorEmphasisLt : p.colorEmphasisDk],
        ['surface', lt ? p.colorSurfaceLt : p.colorSurfaceDk],
        ['surface-hover', lt ? p.colorSurfaceHoverLt : p.colorSurfaceHoverDk],
        ['border', lt ? p.colorSurfaceBorderLt : p.colorSurfaceBorderDk],
        ['muted-bg', lt ? p.colorMutedBgLt : p.colorMutedBgDk],
        ['subtle-bg', lt ? p.colorSubtleBgLt : p.colorSubtleBgDk],
        ['muted-text', lt ? p.colorMutedTextLt : p.colorMutedTextDk],
        ['nav-bg', lt ? nav.navBgLt : nav.navBgDk],
        ['nav-text', lt ? nav.navTextLt : nav.navTextDk],
        ['nav-border', lt ? nav.navBorderLt : nav.navBorderDk],
    ];
}

/** `generated/_theme.scss`: solo DATI Sass (nessun output CSS), letti da bootstrap.scss e base.scss.
 *  Palette per tono, coloriNuovi (nome classe Bootstrap + nome token), leve statiche e font del design system. */
export function buildThemeScss(p: PaletteTokens, cfg: ThemeScssConfig): string {
    const { aspetto } = cfg;
    const movimento = MOVIMENTO_DURATA[aspetto.movimento];
    const elevazione = OMBRA_TIERS[aspetto.elevazione.ombra];
    const { pannello: raggioPannello, ...scalaRaggi } = ANGOLI_TIERS[aspetto.elevazione.angoli];
    const pulsazione = PULSAZIONE_TIERS[aspetto.pulsazione];
    const densita = DENSITA_TIERS[aspetto.densita];
    const fonts = cfg.fonts;
    // Fallback locale metric-matched per font.principale — vedi font-fallback-metrics.ts. `null` in
    // ogni ambiente senza i font veri sul disco (dev fuori Docker): lo stack del corpo resta com'è, nessun
    // @font-face di fallback scritto.
    const fontFallback = buildFontFallback(aspetto.font);
    // Lo stack del corpo inizia sempre con `"${targetFamily}"` (resolveFonts lo costruisce da un solo
    // nome quotato): un replace non globale sulla PRIMA occorrenza inserisce il fallback subito dopo,
    // prima della famiglia generica — mai ricostruito a mano, per non divergere da stack() se cambia.
    const corpo = fonts.principale && fontFallback
        ? fonts.principale.replace(`"${fontFallback.targetFamily}"`, `"${fontFallback.targetFamily}", "${fontFallback.fallbackFamily}"`)
        : fonts.principale;
    // I font del design system come li legge bootstrap.scss: i tre ruoli (null = quello di Bootstrap) e gli aggiuntivi
    // per chiave kebab-case, quella della classe `.font-<chiave>` e della variabile `--bs-font-<chiave>`.
    const sassStack = (stackCss: string | null): string => stackCss == null ? 'null' : sassString(stackCss);
    const themeFonts = sassMap([
        ['base', sassStack(corpo)],
        ['monospace', sassStack(fonts.mono)],
        ['headings', sassStack(fonts.titoli)],
        ['emoji', sassString(EMOJI_WEB_FAMILIES)],
        ['aggiuntivi', Object.keys(fonts.aggiuntivi).length
            ? sassMap(Object.entries(fonts.aggiuntivi).map(([chiave, stackCss]): [string, string] => [toKebabCaseLabel(chiave), sassString(stackCss)]), '        ')
            : '()'],
    ], '    ');

    const staticVars: [string, string][] = [
        ['movimentoPagina', movimento.pagina],
        ['movimentoPannello', movimento.pannello],
        ['movimentoMicro', movimento.micro],
        ['elevazioneRaggio', raggioPannello],
        ['shadowElevated', elevazione.ombra],
        ['shadowElevatedHover', elevazione.ombraHover],
        // Barre agganciate a un bordo (navbar sotto, footer e fasce in fondo sopra): distacco dal
        // contenuto, graduato dalla stessa `elevazione` delle superfici sollevate.
        ['shadowBarDown', elevazione.ombraBarraGiu],
        ['shadowBarUp', elevazione.ombraBarraSu],
        // Navbar e footer: con `navbar.superficie` 'body' sono la pagina stessa, un'ombra li staccherebbe.
        ['shadowNavbar', aspetto.navbar.superficie === 'body' ? 'none' : elevazione.ombraBarraGiu],
        ['shadowFooter', aspetto.navbar.superficie === 'body' ? 'none' : elevazione.ombraBarraSu],
        // Respiro di pannello e shell (`densita`): sotto md e da md in su.
        ['densitaRespiro', densita.respiro],
        ['densitaRespiroLargo', densita.respiroLargo],
        // Larghezza massima dello shell, da `larghezza`.
        ['larghezzaShell', CONTENT_WIDTH_SHELL_MAX[aspetto.larghezza]],
        ['pulsazioneNome', pulsazione.nome],
        ['pulsazioneSpread1', pulsazione.spread1],
        ['pulsazioneTrasparenza1', pulsazione.trasparenza1],
        ['pulsazioneSpread2', pulsazione.spread2],
        ['pulsazioneTrasparenza2', pulsazione.trasparenza2],
        ['lightboxRaggio', aspetto.lightboxArrotondato ? '4px' : '0px'],
        // Linea del contenuto per navbar e footer (.shell-line in _layout.scss): c'è il pannello
        // (da `superfici`), e di quante colonne su 12 rientra da lg in su (l'offset-lg-N di
        // `larghezza`, sola fonte). Senza pannello `larghezza` non vale: rientro zero.
        ['superficiPannello', aspetto.pannello ? '1' : '0'],
        ['larghezzaColonne', aspetto.pannello ? String(CONTENT_WIDTH_OFFSET_LG[aspetto.larghezza]) : '0'],
        // Base del rem (`font.scala`): html { font-size } in _base.scss, in percentuale.
        ['fontScala', String(aspetto.font.scala)],
        // Campionario del design system (`colori.campioni`): solo variabili, nessuna classe.
        ...Object.entries(aspetto.colori.campioni).map(([nome, hex]): [string, string] => [`campione${toPascalCaseLabel(nome)}`, hex]),
    ];

    const faces = fonts.fontFaces.map(f => sassMap([
        ['family', sassString(f.family)],
        ['url', sassString(f.url)],
        ['format', sassString(f.format)],
        ['weight', String(f.weight)],
        ['style', f.style],
    ], '        '));

    // Chiave = nome della classe Bootstrap (.btn-oro-chiaro), "token" = suffisso di --color<Token>.
    const custom = Object.entries(p.coloriNuovi).map(([label, hex]): [string, string] =>
        [toKebabCaseLabel(label), `("token": ${sassString(toPascalCaseLabel(label))}, "hex": ${hex})`]);

    // Colori d'accento per tono: (fill, testo). Il fill è quello che il design system ha scelto,
    // il testo la sua variante leggibile sulle superfici del tono (PaletteTokens.accentText).
    const accent = (fillLt: string, fillDk: string, text: { lt: string; dk: string }): string =>
        `("light": (${fillLt}, ${text.lt}), "dark": (${fillDk}, ${text.dk}))`;
    const accents: [string, string][] = [
        ['secondary', accent(p.colorSecondaryLt, p.colorSecondaryDk, p.accentText['secondary'])],
        ...(p.colorInfo ? [['info', accent(p.colorInfo, p.colorInfo, p.accentText['info'])] as [string, string]] : []),
        ...Object.entries(p.coloriSemantici).map(([nome, hex]): [string, string] => [nome, accent(hex, hex, p.accentText[nome])]),
        ...Object.entries(p.coloriNuovi).map(([label, hex]): [string, string] =>
            [toKebabCaseLabel(label), accent(hex, hex, p.accentText[label])]),
    ];

    return [
        '// Generato da generate-statics.ts dalla palette del design system attivo: non modificare,',
        '// si rigenera a ogni build/dev.',
        `$theme-tema: ${p.colorTema};`,
        `$theme-info: ${p.colorInfo ?? 'null'};`,
        // success/warning/danger del design system; quelli assenti restano i !default di Bootstrap.
        `$theme-semantici: ${Object.keys(p.coloriSemantici).length ? sassMap(Object.entries(p.coloriSemantici)) : '()'};`,
        // Scala dei raggi di Bootstrap, da `elevazione.angoli` (il raggio del pannello è fra le leve statiche).
        `$theme-angoli: ${sassMap(Object.entries(scalaRaggi))};`,
        `$theme-light: ${sassMap(toneEntries(p, 'light', aspetto.navbar.superficie))};`,
        `$theme-dark: ${sassMap(toneEntries(p, 'dark', aspetto.navbar.superficie))};`,
        `$theme-custom: ${custom.length ? sassMap(custom) : '()'};`,
        `$theme-accents: ${sassMap(accents)};`,
        // Polarità reale di ogni tono: con vividezza il "tono scuro" di un brand chiaro ha
        // un fondo chiaro (e viceversa). Bootstrap usa le derivazioni della polarità, non del nome.
        `$theme-polarity: ${sassMap([
            ['light', AppearanceService.prefersDarkText(p.colorBaseLt) ? 'light' : 'dark'],
            ['dark', AppearanceService.prefersDarkText(p.colorBaseDk) ? 'light' : 'dark'],
        ])};`,
        `$theme-static: ${sassMap(staticVars.map(([k, v]) => [k, sassString(v)]))};`,
        `$theme-fonts: ${themeFonts};`,
        `$theme-font-faces: (${faces.length ? faces.join(', ') + ',' : ''});`,
        // family va quotata (stringa CSS); src è già CSS e si interpola senza virgolette; i quattro descrittori NO: sassString() li
        // renderebbe `"99.36%"`, stringa non valida per una proprietà <percentage> e ignorata in silenzio dal browser.
        `$theme-font-fallback: ${fontFallback ? sassMap([
            ['family', sassString(fontFallback.fallbackFamily)],
            ['src', sassString(fontFallback.src)],
            ['ascentOverride', fontFallback.ascentOverride],
            ['descentOverride', fontFallback.descentOverride],
            ['lineGapOverride', fontFallback.lineGapOverride],
            ['sizeAdjust', fontFallback.sizeAdjust],
        ], '    ') : 'null'};`,
        '',
    ].join('\n');
}
