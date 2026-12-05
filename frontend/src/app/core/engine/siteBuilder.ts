import { InjectionToken, isDevMode, type Type } from '@angular/core';
import type { PageType } from '../../site';
import type { PageBaseComponent } from './pages/page-base.component';
import { environment } from '../../../environments/environment';
import { hasCookiesConfigured } from './services/cookie/cookie-utils';
import { SITE_MAP_PAGE, buildPolicySection, buildSiteMapPage, filterManagedLegalPages, resolveLegalPages, type LegalDefinition, type LegalPageSpec } from './legal/legal-pages';
import type { StructuredDataInput } from './services/structured-data';
import type { BreadcrumbItem, BreadcrumbContext } from './services/breadcrumb';
import type { NavLink } from './shell-nav';
import {
    ERROR_CHROME_DEFAULT, LEGAL_CHROME_DEFAULT, NAKED_CHROME,
    validateDesignSystemPreset, risolviAspetto,
    type ContentWidth,
    type DesignSystemFactory, type DesignSystemPreset, type PageRole, type SpecRuoloPagina, type Aspetto,
} from './design-system-presets';
import { resolveFonts, type ResolvedFonts } from './font-system';

export type { PageRole, SmokeSettings } from './design-system-presets';

/** Pagine legali: tipi della sezione `legal` di `site.ts`. */
export type { LegalDefinition, LegalSlot, ExtraLegalPage, LegalPageSpec } from './legal/legal-pages';

// ======================================================
// MODELLI DI CONFIGURAZIONE
// ======================================================

export const SITE_CONFIG = new InjectionToken<SiteConfig>('SITE_CONFIG');

/**
 * Chrome GIÀ RISOLTA (da `resolveRuoloPagina`) per il ruolo della pagina attiva — output del design
 * system, mai scritta a mano. `AppComponent` la legge da `route.data[CHROME_DATA_KEY]`
 * (`normalizeSitePage` → `routing.ts`) per decidere come renderizzarsi ad ogni navigazione.
 */
export interface RouteChrome {
    /** Mostra la navbar. */
    showNav?: boolean;
    /** Mostra il pannello contenuti. */
    showPanel?: boolean;
    /** Mostra il footer. */
    showFooter?: boolean;
    /** Vista full-bleed senza pannello/container. */
    fitViewport?: boolean;
    /** Mostra l'effetto smoke su questa rotta. */
    showSmoke?: boolean;
    /** Mostra il breadcrumb su questa rotta. */
    showBreadcrumb?: boolean;
    /** Mostra l'icona di brand nella navbar su questa rotta. */
    showBrandIcon?: boolean;
    /** Larghezza del contenuto su questa rotta (assente: quella del design system). */
    larghezza?: ContentWidth;
    /** Navbar agganciata in cima su questa rotta (assente: quella del design system). */
    navbarFissa?: boolean;
    /** Nome del sito accanto all'icona su questa rotta (assente: quello del design system). */
    marchioNome?: boolean;
}

/** Chiave in `route.data` riservata a `RouteChrome`. */
export const CHROME_DATA_KEY = 'engineChrome';

/** Esposizione di contatti/dati facoltativi nel JSON-LD pubblico (nodo brand). */
export interface JsonLdContactExposure {
    email?: boolean;
    telefono?: boolean;
    indirizzo?: boolean;
    partitaIva?: boolean;
    codiceFiscale?: boolean;
}

/** Configurazione generale del sito. */
export interface SiteConfig {
    /** Nome applicativo del sito. */
    appName: string;
    /** Il design system attivo con ogni default applicato (`risolviAspetto`): unica fonte per navbar,
     *  footer, pannello, colori, movimento e il resto dell'aspetto del sito. */
    aspetto: Aspetto;
    /** Font risolti via `resolveFonts()` (stack per ruolo e per chiave, @font-face, font custom): unica fonte per il tema, le
     *  immagini generate e il server. */
    fonts: ResolvedFonts;
    /** Configurazione SEO di sito con ogni default applicato (`SiteDefinition.configSEO`). */
    configSEO: ConfigSEORisolta;
    /** Versione canonica dell'applicazione (es. "1.2.0"). */
    version: string;
    /** Descrizione generale del sito per-lingua (chiavi = tag lingua). */
    description: Record<string, string>;
    /** Il colore del brand: `colori.brand` del design system attivo (default `'#0d6efd'`, il blu di Bootstrap), come
     *  `aspetto.colori.brand`. Tenuto qui perché è il colore d'identità che leggono og:image, icone e palette. */
    colorTema: string;
    /** Link di login in navbar: `Features.PublicLogin` (global-settings.json). */
    showLoginInHeader: boolean;
    /** Mostra il campanellino delle notifiche realtime. Default: false. */
    showNotifications: boolean;
    /** Abilita funzionalità PWA (Service Worker e installazione offline). Default: `false`. */
    isWebApp: boolean;
    /** Chrome del ruolo 'error', già risolta dal design system: `routing.ts` la applica alle rotte di errore (404/401...), che restano nell'Engine e non passano dalla DSL delle pagine. */
    errorChrome: SpecRuoloPagina;
    /** Pagina a cui reindirizzare l'utente se non autenticato; senza, la guard mostra una modale d'errore. */
    loginPage?: PageType | null;
    /** Pagina home usata dal logo nella navbar. */
    homePage?: PageType | null;
    /** Pagine legali create dall'Engine (risolte dalla sezione `legal` di `site.ts`). */
    legalPages: readonly LegalPageSpec[];
    /** `PageType` della Cookie Policy, o `null` se il sito non usa cookie (nessuna Cookie Policy). */
    cookiePolicy: PageType | null;
    /** Scarica il codice di una pagina quando chi naviga mostra l'intento (puntatore fermo su un link, focus, inizio di un tocco): vedi {@link SiteDefinition.prefetchOnIntent}. */
    prefetchOnIntent: boolean;
    /** Override del calcolo breadcrumb per-PageType. */
    resolveBreadcrumb?: (pageType: PageType, ctx: BreadcrumbContext) => BreadcrumbItem[] | null;
    /** Intervallo (ms) del polling `VersionCheckService` sul meta `app-version` di `index.html`.
     *  Default 10 minuti. Un sito con contenuto che cambia raramente può volerlo più diradato
     *  (meno richieste); non tocca `SwUpdate` (PWA), che resta guidato dal Service Worker. */
    versionCheckIntervalMs?: number;
    /** Override della UX all'aggiornamento rilevato (default: dialog bloccante + reload). `apply` incapsula già l'eventuale Service Worker: il figlio decide solo quando/se chiamarlo. */
    onVersionUpdateAvailable?: (apply: () => void) => void;
}

// ======================================================
// MODELLI DELLE PAGINE
// ======================================================

/** Segmento di path: uno per tutte le lingue, o uno per lingua. */
export type LocalizedPath = string | Partial<Record<string, string>>;

/** Proprietà comuni a tutte le tipologie di pagina. */
type BasePageInput = {
    /** Segmento di path relativo (stringa singola o record per-lingua). */
    path: LocalizedPath;
    /** Titolo o chiave di traduzione associata alla pagina. */
    title: string;
    /** Inclusione della pagina nella build finale. Default: true */
    enabled?: boolean;
    /** Richiede autenticazione per l'accesso (forza `renderMode: 'client'`). */
    requiresAuth?: boolean;
    /** Richiede uno dei ruoli indicati (basta averne uno), letti da `roles` nel payload di sessione. Implica
     *  `requiresAuth` (login, SSR spento); chi è loggato ma senza il ruolo va alla pagina 403. Su una pagina
     *  contenitore vale per l'intero sottoalbero. La protezione vera resta `[Authorize(Roles = "...")]` nel backend. */
    requiresRole?: string | readonly string[];
    /** Dati arbitrari aggiuntivi associati alla pagina. */
    data?: Record<string, unknown>;
    /** Compare nella Mappa del sito in HTML (`legal.siteMap`). Default `true` per ogni pagina pubblica senza `:param`, anche `noindex`;
     *  `false` per una pagina che non è una meta (un «grazie»). Login e pagine riservate non compaiono mai. */
    inSiteMap?: boolean;
};

/** Discriminante esplicito delle varianti di pagina supportate dalla DSL. */
export type SitePageKind = 'parent' | 'leaf' | 'external';

/** Strategia di rendering dichiarativa associabile a una pagina interna. */
export type SiteRenderMode = 'client' | 'server';

/** Pagina contenitore per raggruppare altre pagine nell'albero. */
export type ParentPageInput = BasePageInput & {
    kind?: 'parent';
    /** Figli annidati della pagina contenitore. */
    children: SitePageInput[];
    pageType?: never;
    component?: never;
    externalUrl?: never;
    layout?: never;
    renderMode?: never;
    keepOldInstance?: never;
    liveAudit?: never;
};

/** Immagine di anteprima social: `id` = asset statico (mapping.json); `blobGuid` = immagine
 *  caricata nel backend, risolta a runtime. Entrambi valorizzati → vince `blobGuid`.
 *  `soloSfondo`: `true` = immagine intatta, senza titolo né favicon; `false` = con titolo e favicon;
 *  omesso = vale `configSEO.ogImage.soloSfondo` di `site.ts`. Ha effetto solo con un'immagine (`id` o `blobGuid`). */
export type OgImageRef = { id?: string; blobGuid?: string; soloSfondo?: boolean };

/** Configurazione SEO di sito (`SiteDefinition.configSEO`): valori che valgono per tutto il sito.
 *  `ogImage.soloSfondo` si cambia per una pagina con `otherSEO.ogImage.soloSfondo`. */
export interface ConfigSEO {
    /** Anteprima social generata. */
    ogImage?: {
        /** `true` = og:image con l'immagine intatta, senza titolo né favicon. Default `false`.
         *  Una pagina lo cambia con `otherSEO.ogImage.soloSfondo` ({@link OgImageRef}). */
        soloSfondo?: boolean;
    };
    /** Percorso backend per un'immagine blob dinamica dato il GUID (og:image, icona di brand...).
     *  Default: convenzione `BlobController` (`blob/{guid}?webopt=true`) — un endpoint blob
     *  diverso nel progetto figlio sovrascrive solo questo hook. */
    resolveBlobImageUrl?: (guid: string) => string;
    /** Personalizza il tag `<title>` (e og:title/twitter:title/og:image:alt). Default: `"${pageTitle} | ${appName}"`. */
    formatBrowserTitle?: (pageTitle: string, appName: string) => string;
    /** Quali dati facoltativi di `identity` finiscono nel JSON-LD del brand. */
    jsonld?: JsonLdContactExposure;
    /** Cache in-process per l'endpoint `/sitemap.xml` delle pagine con `dynamicParams`. Default `true`. */
    dynamicSitemapCache?: boolean;
}

/** {@link ConfigSEO} con ogni default applicato. */
export interface ConfigSEORisolta {
    ogImage: { soloSfondo: boolean };
    resolveBlobImageUrl?: (guid: string) => string;
    formatBrowserTitle?: (pageTitle: string, appName: string) => string;
    jsonld: JsonLdContactExposure;
    dynamicSitemapCache: boolean;
}

/** Fonde l'`ogImage` di un `contentLoader` con quello statico: un `id`/`blobGuid` non vuoto del loader sostituisce
 *  l'immagine della pagina, altrimenti resta quella della pagina (o la card generata); `soloSfondo` del loader vince
 *  se dichiarato. `false` del loader = nessuna og:image. */
export function mergeOgImage(base: OgImageRef | false | undefined, over: OgImageRef | false | undefined): OgImageRef | false | undefined {
    if (over === false) return false;
    if (!over || typeof over !== 'object') return base;
    const pagina = base && typeof base === 'object' ? base : undefined;
    const soloSfondo = over.soloSfondo ?? pagina?.soloSfondo;
    const immagine = over.id || over.blobGuid ? over : pagina;
    // Senza immagine né nel loader né nella pagina resta il valore della pagina (assente o `false`): card generata o niente.
    if (!immagine) return base;
    const ref: OgImageRef = {};
    if (immagine.id) ref.id = immagine.id;
    if (immagine.blobGuid) ref.blobGuid = immagine.blobGuid;
    if (soloSfondo !== undefined) ref.soloSfondo = soloSfondo;
    return ref;
}

/** Pagina interna con componente lazy e rotta Angular. */
export type LeafPageInput = BasePageInput & {
    kind?: 'leaf';
    /** Tipo logico della pagina interna. */
    pageType: PageType;
    /** Loader lazy del componente Angular associato alla pagina. */
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    component: () => Promise<Type<PageBaseComponent<any>>>;
    children?: never;
    /** Cosa È questa pagina — non come appare. */
    layout?: {
        /** Ruolo della pagina (vedi `PageRole` in `design-system-presets.ts`) — governa nav/footer/
         *  pannello/fitViewport/smoke/breadcrumb/fade tramite il design system attivo, non la pagina
         *  stessa. Default: `'default'`. */
        role?: PageRole;
    };
    /** Strategia di rendering della pagina ('server' o 'client'). */
    renderMode?: SiteRenderMode;
    /** Tiene l'istanza del componente quando cambiano solo i parametri di percorso (es. un player con
     *  transizioni interne). Default: false, la pagina si ricrea con stato pulito. */
    keepOldInstance?: boolean;
    /** Come gli audit live (Pa11y/Lighthouse) aprono la pagina. Default: il suo percorso nudo.
     *  `{ query }` per una pagina che senza un query param non ha contenuto (risponde 404): l'audit la apre
     *  con quei valori d'esempio. `false` la toglie dagli audit. */
    liveAudit?: false | { query: Readonly<Record<string, string>> };
    /** Descrizione della pagina per social sharing (og:description). */
    description?: string;
    /** Metadati SEO/social per la pagina. */
    otherSEO?: {
        /** Immagine di anteprima (vedi {@link OgImageRef}). `false` disabilita l'immagine,
         *  `undefined` genera una preview solo testuale. */
        ogImage?: OgImageRef | false;
        /** Tipo Open Graph (default 'website'). */
        ogType?: string;
        /** Dati strutturati (JSON-LD) per la pagina. */
        structuredData?: StructuredDataInput;
        /** Esclude la pagina dall'indicizzazione dei motori di ricerca. */
        noindex?: boolean;
    };
    /** Catalogo runtime di valori per i parametri di rotta `:param`. */
    dynamicParams?: (ctx: DynamicParamsContext) => Promise<SlugNode[]>;
    /** Carica il contenuto della pagina prima del rendering. */
    contentLoader?: ContentLoader;
    externalUrl?: never;
};

/** Pagina esterna con reindirizzamento o link fuori dal sito. */
export type ExternalPageInput = Omit<BasePageInput, 'path'> & {
    kind?: 'external';
    /** Tipo logico della pagina esterna. */
    pageType: PageType;
    /** URL di destinazione esterna. */
    externalUrl: string;
    path?: never;
    component?: never;
    children?: never;
    layout?: never;
    renderMode?: never;
    keepOldInstance?: never;
    liveAudit?: never;
    /** Un link esterno non passa da `routing.ts` (nessun `canActivate`): "richiedi login" non ha
     *  un effetto da applicare. Per nasconderlo a chi non è loggato usa `authOnly` su `addLink`. */
    requiresAuth?: never;
    requiresRole?: never;
};

/** Un elemento dell'albero pagine, dichiarato nel file di area (`pages/*.pages.ts`), non in site.ts (che assembla più aree con uno spread). `kind` è opzionale: il builder lo ricava dalla forma dell'oggetto. */
export type SitePageInput = ParentPageInput | LeafPageInput | ExternalPageInput;

/** Versione normalizzata della pagina contenitore: da qui in poi `kind` è sempre presente. */
export type ParentPage = Omit<ParentPageInput, 'children' | 'kind'> & {
    kind: 'parent';
    children: SitePage[];
};

/** Versione normalizzata della pagina foglia: `otherSEO` appiattito al top-level, le levette di chrome raggruppate in `chrome` (viaggia fino a `route.data[CHROME_DATA_KEY]`); `pageFade` resta a parte, flat, input di PageBaseComponent. */
export type LeafPage = Omit<LeafPageInput, 'kind' | 'layout' | 'otherSEO'> & {
    kind: 'leaf';
    /** Levette di chrome raggruppate, lette dal root via `route.data[CHROME_DATA_KEY]`. */
    chrome: RouteChrome;
    pageFade?: boolean;
    ogImage?: OgImageRef | false;
    ogType?: string;
    structuredData?: StructuredDataInput;
    noindex?: boolean;
};

/** Versione interna normalizzata della pagina esterna. */
export type ExternalPage = Omit<ExternalPageInput, 'kind'> & {
    kind: 'external';
};

export type SitePage = ParentPage | LeafPage | ExternalPage;
export type InternalSitePage = ParentPage | LeafPage;

// Navigazione (header/footer): tipi e risoluzione vivono in `shell-nav.ts`, non qui — dato
// risolvibile a runtime, non struttura del sito. `getLegalFooterLinks` sotto ne resta un
// consumer (la fascia "small prints" DERIVA da `legalPages`, quella sì build-time) e importa
// `NavLink` da lì.

// ======================================================
// TYPE GUARDS
// ======================================================

export const isParentPage = (page: SitePage): page is ParentPage =>
    page.kind === 'parent';

export const isExternalPage = (page: SitePage): page is ExternalPage =>
    page.kind === 'external';

/** Complemento di `isExternalPage`: filtra le pagine valide per Angular Router. */
export const isInternalPage = (page: SitePage): page is InternalSitePage =>
    page.kind === 'parent' || page.kind === 'leaf';

/** Controllo strutturale (non su `kind`): permette a site.ts di restare privo del discriminante esplicito. */
const isParentPageInput = (page: SitePageInput): page is ParentPageInput =>
    'children' in page;

const isExternalPageInput = (page: SitePageInput): page is ExternalPageInput =>
    'externalUrl' in page;

const isLeafPageInput = (page: SitePageInput): page is LeafPageInput =>
    'component' in page;

/** Garantisce che un eventuale `kind` scritto a mano sia coerente con la forma reale dell'oggetto. */
const assertDeclaredKind = (
    page: SitePageInput,
    inferredKind: SitePageKind,
    context: string
): void => {
    if (page.kind && page.kind !== inferredKind) {
        throw new Error(
            `[SiteBuilder] Pagina non valida in ${context}: kind="${page.kind}" non coincide con il tipo dedotto "${inferredKind}".`
        );
    }
};

/** Normalizza una pagina dichiarata dall'utente aggiungendo il `kind` interno e ricorsivamente tutti i figli. Lancia se non specifica `children`, `component` o `externalUrl`. */
const normalizeSitePage = (
    page: SitePageInput,
    context: string,
    ruoli: RuoliDelSito
): SitePage => {
    if (!isExternalPageInput(page) && page.requiresRole !== undefined) {
        if (page.requiresAuth === false) {
            throw new Error(`[SiteBuilder] Pagina non valida in ${context}: requiresRole richiede il login, ma requiresAuth è false.`);
        }
        const roles: readonly unknown[] = [page.requiresRole].flat();
        if (roles.length === 0 || roles.some(r => typeof r !== 'string' || r.trim() === '')) {
            throw new Error(`[SiteBuilder] Pagina non valida in ${context}: requiresRole vuole un ruolo (o un elenco di ruoli) non vuoti.`);
        }
        page = { ...page, requiresAuth: true }; // requiresRole implica il login: spegne l'SSR e mette authGuard, come requiresAuth.
    }

    if (isParentPageInput(page)) {
        assertDeclaredKind(page, 'parent', context);

        // Un figlio pubblico sotto un contenitore riservato resterebbe dietro il guard del padre, ma SSR, in sitemap e indicizzabile.
        if (page.requiresAuth) {
            page.children.forEach((child, index) => {
                if (!isExternalPageInput(child) && child.requiresAuth === false) {
                    throw new Error(`[SiteBuilder] Pagina non valida in ${context}.children[${index}]: requiresAuth è false, ma il contenitore richiede il login. Togli requiresAuth dal figlio o spostalo fuori dal contenitore.`);
                }
            });
        }

        return {
            ...page,
            enabled: page.enabled ?? true,
            kind: 'parent',
            // `requiresAuth` sul contenitore vale per l'intero sottoalbero: senza propagarlo il router
            // metterebbe il guard sul padre, ma i figli resterebbero SSR, in sitemap e indicizzabili.
            children: page.children.map((child, index) =>
                normalizeSitePage(
                    page.requiresAuth && !isExternalPageInput(child)
                        ? { ...child, requiresAuth: child.requiresAuth ?? true, requiresRole: child.requiresRole ?? page.requiresRole }
                        : child,
                    `${context}.children[${index}]`, ruoli)
            )
        };
    }

    if (isExternalPageInput(page)) {
        assertDeclaredKind(page, 'external', context);

        return {
            ...page,
            enabled: page.enabled ?? true,
            kind: 'external'
        };
    }

    if (isLeafPageInput(page)) {
        assertDeclaredKind(page, 'leaf', context);

        const { layout, otherSEO, ...rest } = page;
        const role: PageRole = layout?.role ?? 'default';
        assertRuoloConosciuto(role, ruoli, context);
        const ruoloPagina = resolveRuoloPagina(role, ruoli);
        return {
            ...rest,
            enabled: page.enabled ?? true,
            kind: 'leaf',
            // Flag di layout per route.data, dal ruolo già risolto: fitViewport toglie anche il
            // footer; un campo assente lo decide la shell dal design system.
            chrome: {
                showNav: ruoloPagina.showNav,
                showPanel: ruoloPagina.showPanel,
                showFooter: ruoloPagina.fitViewport ? false : ruoloPagina.showFooter,
                fitViewport: ruoloPagina.fitViewport,
                showSmoke: ruoloPagina.showSmoke,
                showBreadcrumb: ruoloPagina.showBreadcrumb,
                showBrandIcon: ruoloPagina.showBrandIcon,
                larghezza: ruoloPagina.larghezza,
                navbarFissa: ruoloPagina.navbarFissa,
                marchioNome: ruoloPagina.marchioNome,
            } satisfies RouteChrome,
            pageFade: ruoloPagina.pageFade,
            ogImage: otherSEO?.ogImage,
            ogType: otherSEO?.ogType,
            structuredData: otherSEO?.structuredData,
            noindex: otherSEO?.noindex,
        };
    }

    throw new Error(
        `[SiteBuilder] Pagina non valida in ${context}: specificare una delle proprietà "children", "component" o "externalUrl".`
    );
};

/** Normalizza l'intero albero pagine dichiarato, secondo come il design system attivo interpreta il ruolo di ciascuna pagina. */
const normalizeSitePages = (pages: SitePageInput[], ruoli: RuoliDelSito): SitePage[] =>
    pages.map((page, index) => normalizeSitePage(page, `sitePages[${index}]`, ruoli));

/** Raccoglie i `PageType` dichiarati dal figlio nell'albero `pages`. */
const collectDeclaredPageTypes = (pages: SitePageInput[], acc: Set<PageType>): Set<PageType> => {
    for (const page of pages) {
        if (isParentPageInput(page)) {
            collectDeclaredPageTypes(page.children, acc);
        } else if (page.pageType != null) {
            acc.add(page.pageType);
        }
    }
    return acc;
};

// ======================================================
// BUILDER PUBBLICI
// ======================================================

/** Sottoinsieme della configurazione esposto alla factory di `defineSitePages`. */
export type SitePageContext = {
    readonly isWebApp: boolean;
    readonly showLoginInHeader: boolean;
};

/** Comportamento della shell: quale design system è attivo e le funzionalità che non sono estetica (notifiche). Navbar, footer e pannello li decide il design system. */
export interface SiteShellConfig {
    /**
     * Design system attivo — l'UNICA fonte di tono/superfici/`ruoloPagina`/palette (vedi
     * `DesignSystemPreset`, `design-system-presets.ts`). Sempre una factory importata, preset
     * pronto (`components/shared/design-systems/engine/`) o scritto da zero. Assente: i default
     * dell'Engine, gli stessi di `ariaDesignSystem` (tono dall'OS, pannello chiaro, font di sistema).
     */
    designSystem?: DesignSystemFactory;
    /** Mostra il campanellino delle notifiche realtime. Default: false. Disponibilità di una
     *  funzionalità, non estetica — resta una decisione di sito, non del design system. */
    showNotifications?: boolean;
}

/** Struttura e comportamento del sito passati a `buildSite`. */
export interface SiteDefinition {
    /** Pagina di login (target del redirect auth). Se esiste e se è linkata in navbar lo decide
     *  `Features.Login`/`PublicLogin` in global-settings.json, non questo slot. */
    loginPage?: PageType | null;
    /** Pagina home per brand/logo. */
    homePage?: PageType | null;
    /** Pagine legali: uno slot per pagina standard, valorizzato col `PageType` del progetto. */
    legal: LegalDefinition;
    /** Comportamento della shell. */
    shell?: SiteShellConfig;
    /** Abilita funzionalità PWA. Default: `false`. */
    isWebApp?: boolean;
    /** Scarica il codice di una pagina interna prima del clic (puntatore fermo 100 ms, focus, tocco), una volta per pagina; non con `saveData`,
     *  in 2G o a scheda nascosta (`PagePrefetchService`). Default `false`. */
    prefetchOnIntent?: boolean;
    /** Override per-`PageType` del calcolo breadcrumb. */
    resolveBreadcrumb?: (pageType: PageType, ctx: BreadcrumbContext) => BreadcrumbItem[] | null;
    /** Intervallo di polling di `VersionCheckService`. Vedi {@link SiteConfig.versionCheckIntervalMs}. */
    versionCheckIntervalMs?: number;
    /** Override della UX di aggiornamento versione. Vedi {@link SiteConfig.onVersionUpdateAvailable}. */
    onVersionUpdateAvailable?: (apply: () => void) => void;
    /** Configurazione SEO di sito (og:image, titolo, JSON-LD, sitemap). Vedi {@link ConfigSEO}. */
    configSEO?: ConfigSEO;
    /** Factory dell'albero pagine. */
    pages: (ctx: SitePageContext) => SitePageInput[];
}

export type ServerRenderEntry = {
    /** Path completo normalizzato della pagina interna foglia. */
    path: string;
    /** Strategia di rendering finale da esporre al layer server. */
    renderMode: SiteRenderMode;
    /** Richiede login (`requiresAuth`). */
    requiresAuth: boolean;
    /** Esclusa dall'indicizzazione via `otherSEO.noindex`. */
    noindex: boolean;
};

/** Metadati di una singola pagina esposti da ContestoSito. */
export type PageInfo = {
    /** Chiave i18n o testo del titolo. */
    title: string;
    /** Path Angular interno o URL esterno. */
    path: string;
    /** Link verso una risorsa esterna. */
    isExternal: boolean;
    /** Descrizione SEO (chiave i18n o testo statico). */
    description?: string;
    /** Immagine di anteprima (vedi {@link OgImageRef}), o false per disabilitarla. */
    ogImage?: OgImageRef | false;
    /** Tipo Open Graph della pagina. */
    ogType?: string;
    /** Dati strutturati statici (JSON-LD). */
    structuredData?: StructuredDataInput;
    /** Esclusione dall'indicizzazione. */
    noindex?: boolean;
    /** Ultimo aggiornamento REALE del contenuto (ISO 8601), per `og:updated_time` e `dateModified` del JSON-LD.
     *  Lo porta solo l'`info` di un `contentLoader` (vedi {@link ContentLoaderInfo}); assente = data di build. */
    updatedOn?: string;
};

export interface BuiltSite {
    /** Configurazione finale del sito normalizzata. */
    config: SiteConfig;
    /** Pagine interne per Angular Router. */
    pages: InternalSitePage[];
    /** Link alle pagine legali configurate (`config.legalPages`) per lingua. */
    getLegalFooterLinks: (lang?: string) => NavLink[];
    /** Piano di rendering server-only per ogni lingua. */
    serverRenderEntries: ServerRenderEntry[];
    /** Risolve il path associato a un `PageType` nella lingua richiesta. */
    getPath: (type: PageType, lang?: string) => string | null;
    /** Restituisce i metadati completi associati a un PageType nella lingua richiesta. */
    getPageInfo: (type: PageType, lang?: string) => PageInfo | null;
    /** `loginPage` valorizzato in site.ts, anche se il login è spento (`Features`): per i controlli di build. */
    hasLoginPageSlot: boolean;
    /** Pagina legale gestita dall'Engine per un PageType (markdown, data), o null. */
    getLegalPage: (type: PageType) => LegalPageSpec | null;
    /** Voci della sitemap per ogni pagina e lingua. */
    getSitemapEntries: () => SitemapEntry[];
    /** Pagine della Mappa del sito in HTML, per ogni lingua: le pubbliche senza `:param`, anche fuori indice, tranne login e `inSiteMap: false`. */
    getSiteMapPages: () => SitemapEntry[];
    /** Percorsi pubblici SSR per gli audit live. */
    getAuditPaths: () => string[];
    /** Pagine con `dynamicParams` dichiarato per la sitemap dinamica. */
    getDynamicPages: () => DynamicPageEntry[];
    /** Content loader dichiarato dalla pagina, o null. */
    getContentLoader: (type: PageType) => ContentLoader | null;
}

/** Voce arricchita per la generazione della sitemap. */
export type SitemapEntry = {
    path: string;
    description?: string;
    /** Lingua della variante URL. */
    lang: string;
    /** Identità stabile della pagina logica attraverso le lingue. */
    pageType: PageType;
    /** Data (YYYY-MM-DD) di ultima modifica dell'entità. */
    lastmod?: string | null;
    /** Chiave di raggruppamento hreflang aggiuntiva. */
    groupKey?: string;
    /** Titoli (chiave i18n o testo) dei contenitori che portano alla pagina, dal più esterno: la struttura della Mappa del sito in HTML. Solo in `getSiteMapPages()`. */
    trail?: readonly string[];
};

// ======================================================
// ENGINE PRINCIPALE
// ======================================================

/** Risolve un testo per-lingua con fallback a cascata. */
export function pickLocaleText(map: Record<string, string> | undefined, lang: string): string {
    if (!map) return '';
    return map[lang] ?? map[environment.defaultLang] ?? Object.values(map)[0] ?? '';
}

/** Risolve il path (stringa singola o record per-lingua) sulla lingua richiesta. */
export function resolvePagePath(path: LocalizedPath, lang: string, defaultLang: string): string {
    if (typeof path === 'string') return path;
    const resolved = path[lang] ?? path[defaultLang];
    if (resolved === undefined && isDevMode()) {
        console.warn(`[SiteBuilder] path per-lingua senza segmento per "${lang}" né fallback su "${defaultLang}": ${JSON.stringify(path)} — path vuoto, la pagina rischia di collassare sul genitore.`);
    }
    return resolved ?? '';
}

/** Verifica se il path contiene segmenti parametrici `:param`. */
function hasUnresolvedPathParam(path: string): boolean {
    return path.split('/').some(segment => segment.startsWith(':'));
}

/** Restituisce il prefisso di rotta per la lingua ('/en' o stringa vuota per default). */
export function resolveLangPrefix(lang: string, defaultLang: string): string {
    return lang === defaultLang ? '' : `/${lang}`;
}

/** Chiave di lookup in `pageMap`: PageType per lingua default, `type::lang` per altre lingue. */
function pageMapKey(type: PageType, lang: string, defaultLang: string): string {
    return lang === defaultLang ? type : `${type}::${lang}`;
}

/** Tiene solo `[a-zA-Z0-9.\-_]`: evita che stringhe arbitrarie finiscano in header HTTP o manifest PWA. */
function normalizeVersion(v?: string): string {
    return typeof v === 'string' ? v.trim().replace(/[^a-zA-Z0-9.\-_]/g, '') : '';
}

/** Risolve lo slot `loginPage` con `Features` di global-settings.json: login spento → slot come
 *  assente (il backend non ha gli endpoint); `PublicLogin` → link in navbar. */
function normalizeLoginPage(input: SiteDefinition['loginPage']): { page: PageType | null; showInHeader: boolean } {
    if (input == null || !environment.features?.login) return { page: null, showInHeader: false };
    return { page: input, showInHeader: environment.features.publicLogin };
}


/** Risolve `shell.designSystem` eseguendo la sua factory — `undefined` se non impostato. Un design
 *  system è codice (`DesignSystemFactory`), non un dato: qui è dove viene chiamato. */
function resolveDesignSystemPreset(designSystem: DesignSystemFactory | undefined): DesignSystemPreset | undefined {
    return designSystem?.();
}

/** Quello che serve per interpretare i ruoli di pagina: le spec dichiarate e il design system risolto che le vincola. */
interface RuoliDelSito {
    ruoloPagina: Partial<Record<PageRole, SpecRuoloPagina>>;
    aspetto: Aspetto;
}

/** Per ogni campo di ruolo vincolato, se il design system risolto (default compresi) lo tiene acceso. */
const ACCESO_NEL_SITO: Record<Exclude<keyof SpecRuoloPagina, CampoDefault>, (a: Aspetto) => boolean> = {
    showNav: a => a.navbar.show,
    showFooter: a => a.footer.show,
    showPanel: a => a.pannello,
    showSmoke: a => a.smoke.enable,
    showBreadcrumb: a => a.breadcrumb.show,
    pageFade: a => a.transizioni,
};

/** Campi di ruolo che NON sono interruttori del sito: `fitViewport` lo decide il ruolo; gli altri sono default del design system, che il ruolo cambia liberamente. */
type CampoDefault = 'fitViewport' | 'showBrandIcon' | 'larghezza' | 'navbarFissa' | 'marchioNome';

/** Un ruolo può solo spegnere gli interruttori del sito (navbar, footer, pannello, breadcrumb, smoke, fade; vedi `CampoDefault` per gli altri): un campo che il design system risolto tiene spento resta spento anche se il ruolo lo accende. */
function spentoSeSpentoNelSito(chrome: SpecRuoloPagina, aspetto: Aspetto): SpecRuoloPagina {
    let result = chrome;
    for (const field of Object.keys(ACCESO_NEL_SITO) as (keyof typeof ACCESO_NEL_SITO)[]) {
        if (result[field] === true && !ACCESO_NEL_SITO[field](aspetto)) {
            if (result === chrome) result = { ...chrome };
            result[field] = false;
        }
    }
    return result;
}

/** I 4 ruoli di serie dell'Engine — sempre validi, a prescindere dal design system attivo. */
const RUOLI_DI_SERIE = new Set<PageRole>(['default', 'legal', 'error', 'naked']);

/** Spec di un ruolo fra le chiavi PROPRIE di `ruoloPagina`: `'toString'`/`'constructor'` non sono ruoli. */
function specDi(ruoli: RuoliDelSito, role: PageRole): SpecRuoloPagina | undefined {
    return Object.hasOwn(ruoli.ruoloPagina, role) ? ruoli.ruoloPagina[role] : undefined;
}

/** Un ruolo CUSTOM è valido solo se è una chiave di `ruoloPagina` del design system attivo — l'unico punto
 *  che lo scopre, al primo `buildSite()`, non a livello di tipo (vedi `PageRole`). */
function assertRuoloConosciuto(role: PageRole, ruoli: RuoliDelSito, context: string): void {
    if (RUOLI_DI_SERIE.has(role) || Object.hasOwn(ruoli.ruoloPagina, role)) return;
    const noti = [...RUOLI_DI_SERIE, ...Object.keys(ruoli.ruoloPagina)];
    throw new Error(
        `[SiteBuilder] ${context}: layout.role="${role}" non è un ruolo di serie né registrato con ` +
        `ruoloPagina: { "${role}": {...} } dal design system attivo — probabile typo. Ruoli noti: ${noti.join(', ')}.`
    );
}

/** Risolve il ruolo di una pagina nel bundle di comportamento dettato dal design system attivo.
 *  `'naked'` è fisso (`NAKED_CHROME`); `'error'`/`'legal'` hanno un default di Engine sovrascrivibile. */
function resolveRuoloPagina(role: PageRole, ruoli: RuoliDelSito): SpecRuoloPagina {
    if (role === 'naked') return NAKED_CHROME;
    const base = role === 'error' ? ERROR_CHROME_DEFAULT : role === 'legal' ? LEGAL_CHROME_DEFAULT : {};
    return spentoSeSpentoNelSito({ ...base, ...specDi(ruoli, role) }, ruoli.aspetto);
}

/** Un booleano di `configSEO`: se dichiarato deve esserlo davvero, altrimenti il build si ferma. */
function booleanoSEO(percorso: string, valore: unknown, predefinito: boolean): boolean {
    if (valore !== undefined && typeof valore !== 'boolean') {
        throw new Error(`[SiteBuilder] ${percorso}=${JSON.stringify(valore)} deve essere un booleano.`);
    }
    return valore ?? predefinito;
}

/** Una funzione di `configSEO`: se dichiarata deve esserlo davvero. */
function funzioneSEO<F extends (...args: never[]) => unknown>(percorso: string, valore: F | undefined): F | undefined {
    if (valore !== undefined && typeof valore !== 'function') {
        throw new Error(`[SiteBuilder] ${percorso} deve essere una funzione.`);
    }
    return valore;
}

/** Risolve `SiteDefinition.configSEO` con ogni default applicato. */
function risolviConfigSEO(definition: SiteDefinition): ConfigSEORisolta {
    const seo = definition.configSEO;
    for (const [percorso, valore] of [['configSEO', seo], ['configSEO.ogImage', seo?.ogImage], ['configSEO.jsonld', seo?.jsonld]] as const) {
        if (valore !== undefined && (typeof valore !== 'object' || valore === null || Array.isArray(valore))) {
            throw new Error(`[SiteBuilder] ${percorso}=${JSON.stringify(valore)} deve essere un oggetto.`);
        }
    }
    return {
        ogImage: { soloSfondo: booleanoSEO('configSEO.ogImage.soloSfondo', seo?.ogImage?.soloSfondo, false) },
        resolveBlobImageUrl: funzioneSEO('configSEO.resolveBlobImageUrl', seo?.resolveBlobImageUrl),
        formatBrowserTitle: funzioneSEO('configSEO.formatBrowserTitle', seo?.formatBrowserTitle),
        jsonld: {
            email: booleanoSEO('configSEO.jsonld.email', seo?.jsonld?.email, false),
            telefono: booleanoSEO('configSEO.jsonld.telefono', seo?.jsonld?.telefono, false),
            indirizzo: booleanoSEO('configSEO.jsonld.indirizzo', seo?.jsonld?.indirizzo, false),
            partitaIva: booleanoSEO('configSEO.jsonld.partitaIva', seo?.jsonld?.partitaIva, true),
            codiceFiscale: booleanoSEO('configSEO.jsonld.codiceFiscale', seo?.jsonld?.codiceFiscale, false),
        },
        dynamicSitemapCache: booleanoSEO('configSEO.dynamicSitemapCache', seo?.dynamicSitemapCache, true),
    };
}

/** Assembla e normalizza la SiteConfig finale combinando environment e definition. Espone anche i
 *  ruoli del design system attivo: servono a `normalizeSitePages` per interpretare i ruoli di pagina,
 *  senza rieseguire `shell.designSystem`. */
function buildFinalConfig(definition: SiteDefinition): { config: SiteConfig; ruoli: RuoliDelSito } {
    const cfg = environment.config;
    const shell = definition.shell ?? {};
    const preset = resolveDesignSystemPreset(shell.designSystem);
    // Validato di nuovo: un DesignSystemFactory scritto a mano (non via extendDesignSystem) non è
    // validato altrove finché qualcuno lo seleziona.
    if (preset) validateDesignSystemPreset('shell.designSystem', preset);
    const aspetto = risolviAspetto(preset);
    const ruoli: RuoliDelSito = { ruoloPagina: preset?.ruoloPagina ?? {}, aspetto };
    const login = normalizeLoginPage(definition.loginPage);
    const legalPages = resolveLegalPages(definition.legal, hasCookiesConfigured(definition.isWebApp ?? false));
    const cookieSlot = definition.legal.cookie;
    const cookiePage = cookieSlot == null ? null : typeof cookieSlot === 'object' ? cookieSlot.page : cookieSlot;
    const config: SiteConfig = {
        appName: environment.appName,
        versionCheckIntervalMs: definition.versionCheckIntervalMs,
        onVersionUpdateAvailable: definition.onVersionUpdateAvailable,
        version: normalizeVersion(environment.version) || '1.0.0',
        description: cfg.description ?? {},
        colorTema: aspetto.colori.brand,
        aspetto,
        showLoginInHeader: login.showInHeader,
        showNotifications: shell.showNotifications ?? false,
        isWebApp: definition.isWebApp ?? false,
        fonts: resolveFonts(aspetto.font),
        configSEO: risolviConfigSEO(definition),
        prefetchOnIntent: definition.prefetchOnIntent ?? false,
        resolveBreadcrumb: definition.resolveBreadcrumb,
        errorChrome: resolveRuoloPagina('error', ruoli),
        loginPage: login.page,
        homePage: definition.homePage ?? null,
        legalPages,
        cookiePolicy: legalPages.find(spec => spec.page === cookiePage)?.page ?? null,
    };
    return { config, ruoli };
}

/**
 * Percorre l'albero pagine e popola mappe di lookup, configurazione SSR e sitemap per la lingua data.
 * @throws Se rileva PageType duplicati o path interni duplicati.
 */
function processPages(
    pages: SitePage[],
    pageMap: Map<string, PageInfo>,
    serverRenderEntries: ServerRenderEntry[],
    dynamicPages: Map<PageType, DynamicPageEntry>,
    contentLoaders: Map<PageType, ContentLoader>,
    auditPaths: string[],
    loginPageType: PageType | null,
    lang: string,
    defaultLang: string,
    siteMapPages: SitemapEntry[],
): SitemapEntry[] {
    const seenInternalPaths = new Map<string, PageType>();

    const walk = (nodes: SitePage[], parent: string, trail: readonly string[]): SitemapEntry[] =>
        nodes.flatMap((page) => {
            if (!page.enabled) return [];

            if (isExternalPage(page)) {
                const key = pageMapKey(page.pageType, lang, defaultLang);
                if (pageMap.has(key)) {
                    throw new Error(`[SiteBuilder] PageType duplicato rilevato: "${String(page.pageType)}" (lingua "${lang}"). Ogni pagina deve avere un pageType unico.`);
                }
                pageMap.set(key, { title: page.title, path: page.externalUrl, isExternal: true });
                return [];
            }

            const resolvedSegment = resolvePagePath(page.path, lang, defaultLang);
            const fullPath = `/${[parent, resolvedSegment].filter(Boolean).join('/')}`.replace(/\/+/g, '/');

            if (isParentPage(page)) return walk(page.children, fullPath, page.title ? [...trail, page.title] : trail);

            if (seenInternalPaths.has(fullPath)) {
                const engineMap = page.pageType === SITE_MAP_PAGE || seenInternalPaths.get(fullPath) === SITE_MAP_PAGE;
                throw new Error(`[SiteBuilder] Path interno duplicato rilevato: "${fullPath}".` + (engineMap
                    ? ' È l\'indirizzo della Mappa del sito che l\'Engine aggiunge da sé: per usare una tua pagina dichiara `legal: { siteMap: false }` in site.ts (oppure scegli un altro percorso).'
                    : ''));
            }
            const key = pageMapKey(page.pageType, lang, defaultLang);
            if (pageMap.has(key)) {
                throw new Error(`[SiteBuilder] PageType duplicato rilevato: "${String(page.pageType)}" (lingua "${lang}"). Ogni pagina deve avere un pageType unico.`);
            }
            seenInternalPaths.set(fullPath, page.pageType);
            const noindex = page.pageType === loginPageType ? (page.noindex ?? true) : !!page.noindex;
            pageMap.set(key, {
                title: page.title,
                path: fullPath,
                isExternal: false,
                description: page.description,
                ogImage: page.ogImage,
                ogType: page.ogType ?? 'website',
                structuredData: page.structuredData,
                noindex,
            });
            if (page.contentLoader) contentLoaders.set(page.pageType, page.contentLoader);

            const renderMode = page.requiresAuth ? 'client' : (page.renderMode ?? 'server');
            serverRenderEntries.push({ path: fullPath, renderMode, requiresAuth: !!page.requiresAuth, noindex });

            const isLiveAuditEndpoint = page.liveAudit !== false && !page.requiresAuth && renderMode === 'server' && !hasUnresolvedPathParam(fullPath) && lang === defaultLang;
            if (isLiveAuditEndpoint) {
                auditPaths.push(page.liveAudit ? `${fullPath}?${new URLSearchParams(page.liveAudit.query)}` : fullPath);
            }

            // Mappa del sito in HTML: anche le pagine fuori indice, che la `sitemap.xml` non elenca ma sono posti dove andare.
            if (!page.requiresAuth && page.inSiteMap !== false && page.pageType !== loginPageType && !hasUnresolvedPathParam(fullPath)) {
                siteMapPages.push({ path: fullPath, description: page.description, lang, pageType: page.pageType, trail });
            }
            if (page.requiresAuth || noindex) return [];
            if (hasUnresolvedPathParam(fullPath)) {
                if (page.dynamicParams) {
                    const existing = dynamicPages.get(page.pageType);
                    if (existing) {
                        existing.pathByLang[lang] = fullPath;
                    } else {
                        dynamicPages.set(page.pageType, {
                            pageType: page.pageType,
                            description: page.description,
                            pathByLang: { [lang]: fullPath },
                            dynamicParams: page.dynamicParams,
                        });
                    }
                } else if (isDevMode()) {
                    console.warn(`[SiteBuilder] "${fullPath}" è una rotta parametrica: esclusa da sitemap/llms.txt statici (il catalogo concreto arriva da un'API a runtime, non enumerabile a build time). Aggiungi \`dynamicParams\` alla pagina per includerla in sitemap.xml e llms.txt dinamici.`);
                }
                return [];
            }
            return [{ path: fullPath, description: page.description, lang, pageType: page.pageType }];
        });

    return walk(pages, resolveLangPrefix(lang, defaultLang), []);
}

/** Lancia errore se lo slot punta a un PageType non registrato o disabilitato. */
function assertSlotResolved(slotName: string, type: PageType, pageMap: Map<string, PageInfo>): void {
    if (!pageMap.has(type)) {
        throw new Error(
            `[SiteBuilder] Slot "${slotName}" punta a "${String(type)}", non registrato: ` +
            `dichiaralo in "pages" (e verifica che non sia "enabled: false"), oppure rimuovi lo slot.`
        );
    }
}

/** Valida che tutti gli slot di ruolo pagina puntino a pagine registrate. */
function validatePageRefs(config: SiteConfig, legalPages: readonly LegalPageSpec[], pageMap: Map<string, PageInfo>): void {
    if (config.loginPage) assertSlotResolved('loginPage', config.loginPage, pageMap);
    if (config.homePage) assertSlotResolved('homePage', config.homePage, pageMap);
    for (const spec of legalPages) {
        assertSlotResolved(`legal["${spec.markdown ?? spec.folder}"]`, spec.page, pageMap);
    }
}

/** Nodo dell'albero di parametri dinamici per rotte parametriche. */
export interface SlugNode {
    /** Valore concreto del segmento di rotta. */
    slug: string;
    /** Nodi per i parametri successivi della rotta. */
    children?: SlugNode[];
    /** Data di ultima modifica (YYYY-MM-DD) per la sitemap. */
    lastModified?: string;
}

/** Contesto passato a `LeafPageInput.dynamicParams`. */
export interface DynamicParamsContext {
    fetchBackendJson: <T>(path: string) => Promise<T>;
    /** Chiama `path` con `?page=N&pageSize=M` (N da 1) finché una pagina è più corta di `pageSize` e rende tutti gli elementi; la risposta
     *  è un array o `{ items }`. Oltre `maxPages` (di serie 1000) lancia: il backend ignora forse `page`. */
    fetchBackendPages: <T>(path: string, options?: { pageSize?: number; maxPages?: number }) => Promise<T[]>;
}

/** Contesto passato a `LeafPageInput.contentLoader`. */
export interface ContentLoaderContext {
    lang: string;
    /** I valori dei `:segmenti` della rotta. */
    params: Record<string, string>;
    /** I parametri di query dell'indirizzo (il primo valore per chiave), come al momento della risoluzione:
     *  un cambio della sola query sulla stessa pagina non rilancia il `contentLoader`. */
    query: Record<string, string>;
}

/** Esito di `LeafPageInput.contentLoader`. */
export interface ContentLoaderResult {
    content: unknown;
    info?: ContentLoaderInfo;
    structuredData?: StructuredDataInput | null;
}

/** I metadati che un `contentLoader` fonde sopra il `PageInfo` statico della pagina (titolo, descrizione, `noindex`…).
 *  Un campo assente, `undefined` o `null` vale «nessun valore»: resta quello della pagina (`mergeLoaderInfo`). */
export type ContentLoaderInfo = Partial<Omit<PageInfo, 'updatedOn'>> & {
    /** Ultimo aggiornamento REALE del contenuto caricato (es. la data dell'articolo o della scheda), per
     *  `og:updated_time` e `dateModified` del JSON-LD. `Date` o stringa ISO 8601 (`2026-09-22` o con l'ora);
     *  assente, `null` o non valida = resta la data di build. */
    updatedOn?: Date | string | null;
};

/** I campi di {@link PageInfo} che un `contentLoader` può restituire, ognuno col tipo che il resolver accetta. */
const CAMPI_INFO_DEL_LOADER: Record<string, (valore: unknown) => boolean> = {
    title: v => typeof v === 'string',
    path: v => typeof v === 'string',
    description: v => typeof v === 'string',
    ogType: v => typeof v === 'string',
    isExternal: v => typeof v === 'boolean',
    noindex: v => typeof v === 'boolean',
    structuredData: v => typeof v === 'object' && v !== null,
};

/** Un `ogImage` di loader ammesso: `false` (nessuna immagine) o un oggetto con `id`/`blobGuid` stringhe e `soloSfondo` booleano. */
function ogImageValido(valore: unknown): boolean {
    if (valore === false) return true;
    if (typeof valore !== 'object' || valore === null || Array.isArray(valore)) return false;
    const { id, blobGuid, soloSfondo } = valore as Record<string, unknown>;
    return (id === undefined || typeof id === 'string') && (blobGuid === undefined || typeof blobGuid === 'string')
        && (soloSfondo === undefined || typeof soloSfondo === 'boolean');
}

/** Filtra l'`info` di un `contentLoader` prima della fusione col `PageInfo` statico.
 *  - Un campo assente, `undefined` o `null` (e un `ogType` vuoto) è «nessun valore»: non entra, e vale quello della pagina.
 *    Il «no» esplicito si scrive `ogImage: false`, `noindex: false`.
 *  - Un campo noto col tipo sbagliato, e ogni campo sconosciuto, non entra: la pagina tiene il suo valore, e `onScartato` lo segnala.
 *  `updatedOn` è a parte (`mergeLoaderInfo`). */
export function sanitizeContentLoaderInfo(
    info: Record<string, unknown>,
    onScartato: (campo: string, valore: unknown) => void,
): Partial<Omit<PageInfo, 'updatedOn'>> {
    const pulita: Record<string, unknown> = {};
    for (const [campo, valore] of Object.entries(info)) {
        if (valore === undefined || valore === null) continue;
        if (campo === 'ogType' && typeof valore === 'string' && valore.trim() === '') continue;
        if (campo === 'ogImage') {
            if (ogImageValido(valore)) pulita[campo] = valore; else onScartato(campo, valore);
            continue;
        }
        // Solo le chiavi PROPRIE: `'__proto__'`, `'constructor'` e `'toString'` non sono campi del loader.
        const ammesso = Object.hasOwn(CAMPI_INFO_DEL_LOADER, campo) ? CAMPI_INFO_DEL_LOADER[campo] : undefined;
        if (ammesso?.(valore)) pulita[campo] = valore; else onScartato(campo, valore);
    }
    return pulita as Partial<Omit<PageInfo, 'updatedOn'>>;
}

/** Fonde l'`info` di un `contentLoader` sul `PageInfo` statico della pagina: ciò che il loader dichiara (filtrato da
 *  {@link sanitizeContentLoaderInfo}) vince, il resto resta quello della pagina; `ogImage` si fonde con {@link mergeOgImage};
 *  `updatedOn` entra già in ISO, o non entra (resta la data di build). */
export function mergeLoaderInfo(
    base: PageInfo,
    loaderInfo: ContentLoaderInfo,
    onScartato: (campo: string, valore: unknown) => void,
): PageInfo {
    const { updatedOn, ...grezzo } = loaderInfo;
    const rest = sanitizeContentLoaderInfo(grezzo, onScartato);
    const iso = normalizeUpdatedOn(updatedOn);
    const info: PageInfo = { ...base, ...rest, ...(iso && { updatedOn: iso }) };
    if ('ogImage' in rest) info.ogImage = mergeOgImage(base.ogImage, rest.ogImage);
    return info;
}

/** `info.updatedOn` di un `contentLoader` in stringa ISO: una `Date` diventa `YYYY-MM-DD` (come le pagine legali),
 *  una stringa valida resta com'è. Una data non valida non diventa un meta sbagliato: torna null. */
export function normalizeUpdatedOn(value: Date | string | null | undefined): string | null {
    if (value == null) return null;
    if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value.toISOString().slice(0, 10);
    const text = value.trim();
    return text !== '' && !Number.isNaN(Date.parse(text)) ? text : null;
}

export type ContentLoader = (ctx: ContentLoaderContext) => Promise<ContentLoaderResult>;

/** Pagina con parametri dinamici per la sitemap. */
export interface DynamicPageEntry {
    pageType: PageType;
    description?: string;
    pathByLang: Record<string, string>;
    dynamicParams: (ctx: DynamicParamsContext) => Promise<SlugNode[]>;
}

/** Risultato di `flattenDynamicParams` per un percorso radice-foglia. */
export interface FlattenedDynamicParams {
    params: Record<string, string>;
    lastModified?: string;
}

const MAX_FLATTENED_ENTRIES = 50_000;

/** Espande l'albero di SlugNode in combinazioni concrete di parametri rotta. */
export function flattenDynamicParams(path: string, nodes: SlugNode[]): FlattenedDynamicParams[] {
    const paramNames = path.split('/').filter(segment => segment.startsWith(':')).map(segment => segment.slice(1));
    if (paramNames.length === 0) return [];

    const results: FlattenedDynamicParams[] = [];
    let truncated = false;
    const walk = (level: SlugNode[], depth: number, acc: Record<string, string>): void => {
        for (const node of level) {
            if (results.length >= MAX_FLATTENED_ENTRIES) { truncated = true; return; }
            const next = { ...acc, [paramNames[depth]]: node.slug };
            const isLastParam = depth === paramNames.length - 1;
            if (isLastParam) {
                if (node.children?.length && isDevMode()) {
                    console.warn(`[SiteBuilder] dynamicParams per "${path}": il nodo "${node.slug}" ha children oltre l'ultimo parametro della rotta (ne servono ${paramNames.length}) — ignorati.`);
                }
                results.push({ params: next, lastModified: node.lastModified });
            } else if (node.children?.length) {
                walk(node.children, depth + 1, next);
            } else if (isDevMode()) {
                console.warn(`[SiteBuilder] dynamicParams per "${path}": il nodo "${node.slug}" si ferma al livello ${depth + 1} ma la rotta ha ${paramNames.length} parametri — combinazione incompleta, scartata.`);
            }
        }
    };
    walk(nodes, 0, {});
    if (truncated) {
        console.warn(`[SiteBuilder] dynamicParams per "${path}": espansione troncata a ${MAX_FLATTENED_ENTRIES} combinazioni (limite di sicurezza) — il provider sta restituendo più elementi di quanti questa funzione ne accumuli.`);
    }
    return results;
}

/** Sostituisce nel path i segmenti `:param` coi valori di `params`. */
export function applyPathParams(path: string, params: Record<string, string> | undefined, devContext: string): string {
    if (!params) return path;
    return path
        .split('/')
        .map(segment => {
            if (!segment.startsWith(':')) return segment;
            const key = segment.slice(1);
            const value = params[key];
            if (value === undefined) {
                if (isDevMode()) {
                    console.warn(`[SiteBuilder] ${devContext}: manca il valore per il parametro ":${key}" nel path "${path}" — il link resta rotto.`);
                }
                return segment;
            }
            return encodeURIComponent(value);
        })
        .join('/');
}

/** Risolve `legalPages` (non filtrata dall'override) più la mappa del sito, se accesa, in `NavLink[]` per la fascia "small prints". Una voce che non risolve in `pageMap` resta semplicemente assente, come `resolveNavItems` in shell-nav.ts. */
function resolveLegalFooterLinks(
    legalPages: readonly LegalPageSpec[],
    pageMap: Map<string, PageInfo>,
    lang: string,
    defaultLang: string,
    siteMap: boolean,
): NavLink[] {
    // Ordine deciso qui, non dal footer né dal figlio: Mappa del sito, poi le policy nell'ordine di
    // `STANDARD` in legal-pages.ts (privacy, cookie, termini, note legali, accessibilità) e le `extra`.
    return [...(siteMap ? [SITE_MAP_PAGE] : []), ...legalPages.map(spec => spec.page)]
        .map((page): NavLink | null => {
            const entry = pageMap.get(pageMapKey(page, lang, defaultLang));
            return entry ? { label: entry.title, path: entry.path, isExternal: entry.isExternal } : null;
        })
        .filter((item): item is NavLink => item !== null);
}

/** Almeno una pagina mostra lo smoke? Stessa regola di `AppComponent.showSmoke`: il ruolo della pagina può dirlo (`showSmoke`), altrimenti c'è dove c'è il pannello e la vista non è a tutto schermo. */
function anyPageShowsSmoke(pages: readonly SitePage[], pannello: boolean): boolean {
    return pages.some(page => {
        if (!page.enabled) return false;
        if (isParentPage(page)) return anyPageShowsSmoke(page.children, pannello);
        if (page.kind !== 'leaf') return false;
        return chromeShowsSmoke(page.chrome, pannello);
    });
}

/** Lo smoke su una rotta, a smoke acceso nel design system: `showSmoke` del ruolo, altrimenti dove c'è il pannello e la
 *  vista non è full-bleed. Regola unica per il build (`anyPageShowsSmoke`) e per la shell (`AppComponent.showSmoke`). */
export function chromeShowsSmoke(chrome: RouteChrome, pannello: boolean): boolean {
    return chrome.showSmoke ?? (pannello && (chrome.showPanel ?? true) && !(chrome.fitViewport ?? false));
}

/** Spegne (`enabled: false`) la pagina con quel PageType, ovunque sia nell'albero. */
function disablePage(pages: SitePage[], type: PageType): void {
    for (const page of pages) {
        if (page.pageType === type) page.enabled = false;
        if (isParentPage(page)) disablePage(page.children, type);
    }
}

/** Costruisce e valida il ContestoSito dalla SiteDefinition.
 *  @throws Se ci sono duplicati, slot non risolti o la Cookie Policy manca a un sito con cookie. */
export function buildSite(definition: SiteDefinition): BuiltSite {

    const { config: finalConfig, ruoli } = buildFinalConfig(definition);

    const ctx: SitePageContext = {
        isWebApp: finalConfig.isWebApp,
        showLoginInHeader: finalConfig.showLoginInHeader,
    };
    const declaredPages = definition.pages(ctx);

    const declaredPageTypes = collectDeclaredPageTypes(declaredPages, new Set<PageType>());
    const allLegalPages = finalConfig.legalPages;
    const managedLegalPages = filterManagedLegalPages(allLegalPages, declaredPageTypes);

    const policySection = buildPolicySection(managedLegalPages);
    // Mappa del sito: accesa di serie (`legal.siteMap: false` la spegne), in coda alle pagine dichiarate e alle policy.
    const siteMapOn = definition.legal.siteMap !== false;
    const sitePages = normalizeSitePages([...declaredPages, ...(policySection ? [policySection] : []), ...(siteMapOn ? [buildSiteMapPage()] : [])], ruoli);
    // Lo smoke acceso dal design system ma che nessuna pagina mostra (tutti i ruoli senza pannello o a tutto schermo) è come spento: così `AppearanceService.smokeAvailable`
    // e il controllo di pausa non compaiono per un effetto che non si vede mai, e la voce `smokePaused` non entra nella Cookie Policy.
    if (finalConfig.aspetto.smoke.enable && !anyPageShowsSmoke(sitePages, finalConfig.aspetto.pannello)) {
        finalConfig.aspetto.smoke.enable = false;
    }
    // Login spento (Features.Login): la pagina puntata da `loginPage` resta dichiarata ma non viene
    // creata, come una pagina con `enabled: false`.
    if (definition.loginPage != null && !environment.features?.login) {
        disablePage(sitePages, definition.loginPage);
    }

    const pageMap = new Map<string, PageInfo>();
    const serverRenderEntries: ServerRenderEntry[] = [];
    const dynamicPages = new Map<PageType, DynamicPageEntry>();
    const contentLoaders = new Map<PageType, ContentLoader>();
    const auditPaths: string[] = [];
    const defaultLang = environment.defaultLang;
    let sitemap: SitemapEntry[] = [];
    const siteMapPages: SitemapEntry[] = [];

    for (const lang of environment.availableLanguages) {
        sitemap = sitemap.concat(
            processPages(sitePages, pageMap, serverRenderEntries, dynamicPages, contentLoaders, auditPaths, finalConfig.loginPage ?? null, lang, defaultLang, siteMapPages)
        );
    }

    validatePageRefs(finalConfig, allLegalPages, pageMap);

    const legalFooterLinksByLang = new Map<string, NavLink[]>();
    for (const lang of environment.availableLanguages) {
        legalFooterLinksByLang.set(lang, resolveLegalFooterLinks(allLegalPages, pageMap, lang, defaultLang, siteMapOn));
    }

    return {
        config: finalConfig,
        pages: sitePages.filter(isInternalPage),
        getLegalFooterLinks: (lang = defaultLang) => legalFooterLinksByLang.get(lang) ?? legalFooterLinksByLang.get(defaultLang) ?? [],
        serverRenderEntries,
        getPath: (type: PageType, lang = defaultLang) => pageMap.get(pageMapKey(type, lang, defaultLang))?.path ?? null,
        getPageInfo: (type: PageType, lang = defaultLang) => pageMap.get(pageMapKey(type, lang, defaultLang)) ?? null,
        hasLoginPageSlot: definition.loginPage != null,
        getLegalPage: (type: PageType) => managedLegalPages.find(spec => spec.page === type) ?? null,
        getSitemapEntries: () => sitemap,
        getSiteMapPages: () => siteMapPages,
        getAuditPaths: () => auditPaths,
        getDynamicPages: () => Array.from(dynamicPages.values()),
        getContentLoader: (type: PageType) => contentLoaders.get(type) ?? null,
    };
}
