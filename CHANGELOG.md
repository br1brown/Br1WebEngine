# Changelog

Cosa cambia nel template tra una versione e l'altra. Per un figlio: cosa aspettarsi al merge dal template.

### Font come i colori: tre ruoli che prendono il posto di Bootstrap, aggiuntivi con classe e variabile (breaking)

- Il gruppo `font` del design system ha tre ruoli che entrano in Bootstrap come i colori: `principale` → `$font-family-base` (`--bs-body-font-family`), `mono` → `$font-family-monospace` (`--bs-font-monospace`: `code`, `pre`, `kbd`, `.font-monospace`), `titoli` → `$headings-font-family`/`$display-font-family` (`--bs-font-headings`: `h1`-`h6`, `.display-*`). Un ruolo assente lascia il font di Bootstrap; senza `titoli`, i titoli seguono il corpo. Prima un font diverso sui titoli voleva un aggiuntivo e una regola CSS scritta a mano nel progetto.
- `font.aggiuntivi` diventa un record `{ chiave: font }`, con le chiavi in camelCase come la palette: ogni voce dà la classe `.font-<chiave>` e la variabile `--bs-font-<chiave>`, compilate nelle utility di Bootstrap, accanto a `.font-monospace` e alla nuova `.font-emoji` (emoji a colori del sistema davanti al corpo). Estendendo un design system gli aggiuntivi si fondono chiave per chiave, come la palette.
- `CustomFontDef` più corto: `family` è facoltativa (vale la `key`) e una faccia può essere solo il nome del file (`faces: ['Mio.woff2']` = regular). La stessa `key` usata in due campi deve avere la stessa definizione.
- Si serve solo ciò che il design system dichiara: `@font-face`, l'endpoint `/cdn-cgi/font` e le og:image conoscono i font del gruppo `font` e nessun altro. Un `SystemFont` del catalogo non dichiarato risponde 404, e il `font` di `og.testo` dev'essere uno dei font dichiarati (prima bastava una voce qualunque di `SystemFont`).
- Fallback anti-CLS: la `@font-face` di ripiego del font principale chiedeva `local("Liberation Sans")`, che su Windows, macOS, iOS e Android non c'è. Per quasi tutti i visitatori non si caricava, e lo swap al font vero spostava comunque le righe. Ora chiede prima il font metric-compatibile del sistema (Arial, Times New Roman, Courier New), poi Liberation e Arimo/Tinos/Cousine. Le loro misure sono costanti nel codice: il build non legge più nessun file Liberation. La larghezza si confronta su un testo campione misurato nel font vero col motore delle og:image, non più su `OS/2.xAvgCharWidth`, che è la media su tutti i glifi del file e cambia con quanti simboli e alfabeti il font porta (Liberation Sans dichiara 1187, Arial 904, con le stesse larghezze lettera per lettera). Funziona anche su un font custom in WOFF2.
- og:image: il ripiego per i caratteri che il font scelto non ha è il font principale del sito, non più il Liberation del suo genere. Liberation resta il font delle og:image solo quando il design system non sceglie un `principale`.
- Documentata la licenza dei font custom: `fonts/` resta in `.gitignore` (un font comprato di norma non si ridistribuisce, e un repo lo ridistribuisce); un font libero si versiona file per file con un'eccezione nel `.gitignore` del progetto.

Al merge
- Breaking, `--fontFamily` e `--fontFamily-<key>` non esistono più: nello SCSS di progetto `var(--fontFamily)` diventa `var(--bs-body-font-family)`, `var(--fontFamily-<Key>)` diventa `var(--bs-font-<chiave>)` dell'aggiuntivo corrispondente. Una regola `font-family` scritta a mano su `h1`-`h6` si toglie in favore di `font.titoli`.
- Breaking, `font.aggiuntivi: [SystemFont.Roboto, mioFont]` diventa `font.aggiuntivi: { roboto: SystemFont.Roboto, mio: mioFont }`: la chiave è il nome della classe e della variabile.
- Breaking, se `og.testo` restituiva un font non dichiarato nel gruppo `font`: aggiungilo fra gli aggiuntivi, o il server lo ignora con un avviso.
- Cambi di API, se il progetto le usava: `SiteConfig.customFontsCatalog`, `webStack`, `customFontVars`, `systemUiFonts`, `SYSTEM_UI_STACK` eliminati. `ResolvedFonts` porta `principale`/`mono`/`titoli` (stack o `null`), `aggiuntivi`, `fontFaces`, `systemFonts` e `customFonts`; lo stack del corpo si ottiene con `bodyStack(fonts)`.
- `system-font-endpoint.spec.ts` legge il font servito dal design system attivo invece di nominare Roboto.

### og:image disegnate con un canvas: WOFF2 senza conversioni, emoji a colori, immagini del browser nel font del sito

- Il testo delle og:image non passa più da un SVG disegnato da sharp (librsvg, fontconfig), ma da un canvas 2D lato server (`@napi-rs/canvas`, Skia): lo stesso modello del canvas del browser. L'impaginazione produce operazioni di disegno e un solo pittore (`services/img-draw.ts`) le disegna sui due lati. sharp resta per la foto di sfondo, la composizione e la codifica.
- I font si registrano dai loro file (`server/canvas-fonts.ts`): ogni faccia dei `SystemFont`, dei font custom del catalogo e del font emoji, col suo peso e stile come in una regola `@font-face`, sotto un nome interno (`br1-<key>`). TTF, OTF, WOFF e WOFF2, anche variabili, si aprono così come sono: la copia TTF all'avvio (voce precedente) non serve più, e sparisce con `woff2`, `fonts-to-ttf.mjs` e la configurazione fontconfig del container. Un omonimo installato non può più prendere il posto del font dichiarato.
- Garanzia dei font: per i `SystemFont` e il font emoji il build dell'immagine (`system-fonts-installed.ts`) controlla che ogni file sia il font dichiarato (famiglia, peso e stile letti dalle sue tabelle `name` e `OS/2`) e che si registri; un file diverso o che non si apre ferma il build. I font custom li registra il server prima di ascoltare: nel container (`OG_FONTS_STRICT=1`, nel Dockerfile) una faccia assente o rotta ferma l'avvio con l'elenco; fuori dal container è una riga di avviso.
- Misura: `measureText` del motore che disegna, nello stesso font. Sparisce il lettore di tabelle di larghezze (`server-font-metrics.ts`, `FONT_METRICS`) con le sue stime; resta, ridotto a `scripts/build/sfnt-tables.ts`, solo per le metriche del fallback anti-CLS. Grassetto e corsivo mancanti si sintetizzano come nel browser. Si va a capo e si tronca per grafemi, mai a metà di un'emoji composta.
- Emoji a colori nelle og:image (bandiere, toni della pelle, sequenze composte): Noto Color Emoji (`font-noto-emoji`), ultimo nello stack dopo il font e il Liberation del suo genere.
- Nel browser `ImgBuilderService` disegnava un SVG come immagine, e un SVG così non vede i `@font-face` della pagina: le immagini generate lato client usavano un font di sistema e il testo poteva uscire dal badge misurato nel font del sito. Ora disegna sul canvas dopo aver caricato i font (`document.fonts.load`).
- Due facce con lo stesso peso e stile in un `CustomFontDef` ora fermano il build: una delle due spariva in silenzio (tipico: i file `latin` e `latin-ext` di Google Fonts, da unire in un file).

Al merge
- `frontend/fonts-to-ttf.mjs` è stato eliminato: accetta la cancellazione (scaffold). `FONTS_TTF_DIR` non serve più.
- `package-lock.json` (condiviso): una dipendenza nuova, `@napi-rs/canvas`; in conflitto, `npm install` dopo il merge lo rigenera. `angular.json` la dichiara in `externalDependencies` (binario nativo, esbuild non lo impacchetta).
- Cambi di API, se il progetto le usava (breaking): `FontMetrics`/`FONT_METRICS` (`services/font-metrics.ts`), `ResolvedFonts.serverStack`/`serverKey`, `systemFontServerStack`, `customFontServerFamilyStack` eliminati. In `ImgBuilderService` `PillResult.svg` e `buildCaption().svg` diventano `ops` (operazioni da disegnare con `paintOps`), `buildSvg` diventa `layoutPlain`, e `fontFamily` passa da `PillOptions`/`CaptionOptions` alle opzioni `*OverlayOptions`. Chi usa `[appImgRender]` o i metodi `build*Canvas` non deve cambiare niente.
- Un `CustomFontDef` con due facce uguali (peso e stile) va corretto: il build lo dice.
- L'immagine del frontend cresce di circa 40 MB (Skia e il font emoji). Le og:image si rigenerano da sole (`LAYOUT_VERSION` e `IMAGE_PREVIEW_VERSION` a 4).

### og:image: il font del sito arriva nell'immagine, e il testo non esce più dal badge

- La libvips inclusa in sharp ha un FreeType che non apre WOFF né WOFF2: un font custom in quei formati non è mai arrivato nell'og:image, che ripiegava su un font di sistema (in genere Noto Sans). Ora il container, a ogni avvio, ne scrive una copia TTF in `/tmp/fonts-ttf` (`frontend/fonts-to-ttf.mjs`, lanciato da `docker-entrypoint.sh`: WOFF2 con `woff2_decompress` del pacchetto Alpine `woff2`, WOFF decompresso in Node), registrata in fontconfig: l'og:image usa il font del sito, e il sito continua a servire il WOFF2. Un font che non si converte resta com'è, con una riga nel log, e l'avvio non si ferma; un WOFF2 con accanto il suo TTF non si duplica. Fuori dal container (sviluppo) non c'è conversione, e l'immagine ripiega come prima.
- Con un font custom variabile (più istanze nello stesso file, es. Light…Bold) il nome di famiglia passato a librsvg era l'output intero di `fc-scan`, una riga per istanza incollate insieme: un nome che non esiste. L'immagine ripiegava su un sans di sistema, mentre la misura usava ancora il font dichiarato, più stretto: il sottotitolo usciva dal badge. Ora vale la prima riga.
- Un font custom si misura sul file che viene davvero disegnato (`drawnFontFiles()`, `server/custom-font-detect.ts`): fontconfig interrogato con una configurazione che scarta i WOFF/WOFF2 riconosciuti dalla firma, come li scarta sharp. La copia TTF del container conta come il font dichiarato; qualunque altro file (un ripiego, un TTF con la stessa famiglia) si misura lo stesso, e il log lo dice all'avvio, col motivo.
- Un nome di famiglia con una virgola («Uno, Due») librsvg lo divide in due famiglie e disegna altro: ora la misura segue la stessa divisione.
- Il grassetto si misurava col regular per un fattore medio, e sui glifi stretti il testo disegnato superava la misura (fino all'8% su «iiii» in Noto Sans Bold). Con una faccia bold vera si misura glifo per glifo sulle sue larghezze (`FontMetric.boldAdvance`); il fattore resta per il grassetto sintetico.
- Verificato in un container come quello di produzione: misura contro larghezza disegnata da sharp, su 15 font costruiti apposta (variabile in WOFF2, WOFF e TTF, TTF con estensione `.woff2`, file assente, corrotto o di 2 byte, nomi con `-`, `:` e virgola, nome `-v`, coppia regular e bold, link simbolico, gemello WOFF2 + TTF), regular e bold, 26 e 48 px: nessun testo disegnato più largo della misura. La conversione, su WOFF2 variabile, WOFF, file rotti o troncati e WOFF2 col suo TTF accanto.

Al merge
- Nessuna azione: al prossimo deploy (`deploy.sh` o `deploy-release.sh`, l'immagine si ricostruisce) l'og:image usa il font del sito. Un TTF messo a mano accanto al WOFF2 per aggirare il problema si può togliere.
- `frontend/fonts-to-ttf.mjs` è un file nuovo di scaffold: al merge vince il template.
- Le og:image si rigenerano da sole (`LAYOUT_VERSION` e `IMAGE_PREVIEW_VERSION` a 3 nella chiave della cache). Le piattaforme social tengono la loro copia: per aggiornarla subito, si richiede l'anteprima dal loro strumento di debug.

### Porte pubblicate su 0.0.0.0 anche dietro un reverse proxy

- Il default di `frontend.bind` e `backend.bind` torna `0.0.0.0` anche con `Security.BehindProxy: true`. Con il loopback un reverse proxy in un container (es. Nginx Proxy Manager) non raggiungeva più il sito, perché dalla sua rete il `127.0.0.1` dell'host non c'è: dopo il deploy la home andava in timeout e le API in 504, con i container sani.
- `Security.BehindProxy` non decide più l'indirizzo delle porte: resta per la fiducia negli `X-Forwarded-*` (Node e gateway del backend).
- Con `0.0.0.0` Docker apre la porta anche oltre il firewall dell'host (ufw compreso): da fuori si raggiunge il sito scavalcando il proxy. Per chiuderla serve un bind esplicito, vedi sotto.

Al merge
- Un figlio dietro un proxy nativo sulla stessa macchina (nginx o Caddy dell'host, o un container in `network_mode: host`) che contava sul loopback automatico scrive `"bind": "127.0.0.1"` in `frontend` (e in `backend`, se è pubblico) del `.local`, o la porta resta aperta.
- Con un proxy in un container, per non lasciare la porta aperta: `bind` sull'indirizzo del bridge Docker (es. `172.17.0.1`), che il container del proxy raggiunge e da fuori no.
- Chi aveva già messo `"bind": "0.0.0.0"` per aggirare il problema può toglierlo.

### Logout che vale anche sul server, cambio password che chiude le altre sessioni, risposta oltre il tetto dell'SSR scritta nel log

- Il logout toglieva il token solo dal browser: per il server restava valido fino alla scadenza (50 minuti di serie, e rinnovabile). Ora `SessionLogoutService` chiama `POST /session/logout`, che chiude il login di quel dispositivo (`LoginRevocation`, chiave payload di sessione + `sessionStart`); gli altri dispositivi restano collegati. La chiamata non si aspetta: si esce anche offline. Come la revoca di serie vive in memoria, per istanza: un riavvio la perde.
- `AuthService.RevokeOtherSessionsAsync(User, ct)`: per un cambio password o un «esci dagli altri dispositivi». Revoca tutte le sessioni dell'utente e restituisce un token nuovo per chi l'ha chiesto, nato dopo la revoca.
- Una risposta del backend oltre 1 MB durante il render fa fallire la pagina (502), e il log diceva solo `status 0 (NG02825)`: in produzione Angular non dà altro testo. Ora dice `status 0 (risposta oltre 1048576 byte)`. Il tetto resta quello, ed è il figlio a non salvare contenuti che lo superano.

Al merge
- `core/services/auth.service.ts` è di Dominio: nel suo `logout()` la riga `this.tokenService.clear()` diventa `this.sessionLogout.logout()`, con `private readonly sessionLogout = inject(SessionLogoutService)` (da `../engine/services/session-logout.service`).
- Un cambio password del progetto chiama `RevokeOtherSessionsAsync` e restituisce il token nuovo, che il client salva con `TokenService.store`.

### Blob cancellati non più serviti, upload senza posizione, backup che ferma il rilascio, corpo troppo grande come 413

- Un blob cancellato smetteva di esistere nel backend ma restava servito: `/cdn-cgi/asset` e `/cdn-cgi/preview` con `blobGuid` lo davano dalla cache su disco del Node, e il browser lo teneva un anno (`immutable`). Ora con la copia in cache il Node chiede al backend se il blob c'è ancora (`If-None-Match: *`, un 304 senza corpo, al più una volta al minuto per blob); uno cancellato risponde 404 entro un minuto e le sue copie lasciano il disco. `GET /blob/{slug}` e `/cdn-cgi/asset` su un blob passano a `no-cache` + ETag: il browser rivalida a ogni vista e riceve 304 finché il blob c'è.
- Upload: HEIC, HEIF, AVIF e TIFF escono da `FileBlobStore.AllowedExtensions` di serie. La pulizia della posizione vale per JPEG, PNG e WebP, e quei formati arrivavano col GPS. Un iPhone con `accept="image/*"` converte già le foto HEIC in JPEG prima dell'upload.
- `AppBlobStore`: uno slug senza proprietario registrato (un file messo nel volume a mano, o caricato prima del registro) lo cancella o sostituisce solo un `admin`; prima poteva farlo qualunque utente loggato.
- Deploy: con `Backup` dichiarato, un backup fallito ferma il rilascio del backend prima che configurazione e container cambino (prima avvisava e pubblicava lo stesso, migrazioni comprese). Il backup ora gira dopo il preflight e prima di promuovere la configurazione. `--no-backup` (su `deploy.sh` e `deploy-release.sh`) pubblica comunque, con un avviso.
- Un corpo oltre `[RequestSizeLimit]` (es. più di 64 KB su `POST /diagnostics/ui-fault`) o illeggibile rispondeva 500 e mandava una segnalazione d'errore: l'eccezione di Kestrel non era un'`ApiException`. Ora `ApiExceptionHandler` la traduce in 413 o 400, con ProblemDetails localizzato e senza segnalazione.
- `backup.sh` da Git Bash su Windows non montava la cartella dei backup (la conversione dei percorsi di MSYS riscriveva `<cartella>:/backup`) e il backup falliva, fermando il deploy. Ora la cartella passa in forma Windows e senza conversione; su Linux e macOS non cambia niente.

Al merge
- Un progetto che accetta HEIC, AVIF o TIFF li riaggiunge in `AppBlobStore.AllowedExtensions`, sapendo che arrivano con la posizione.
- `AppBlobStore.cs` è di Dominio: chi ne ha una versione propria porta a mano il cambio di `EnsureAuthorizedAsync` (`ownerId is not null && ownerId == session?.UserId`).
- `AssetHandler.serveImage`/`serveFile` non hanno più il parametro `immutable`.

### Confronto con gli standard: header, accessibilità, SEO, upload, deploy

Backend
- Ogni 401 porta `WWW-Authenticate` (RFC 9110 §11.6.1): `Bearer` col login acceso, altrimenti `ApiKey header="X-Api-Key"`.
- I token JWT si accettano firmati con HS256 e nessun altro algoritmo (`ValidAlgorithms`, RFC 8725 §3.1).
- Gli header inoltrati (`X-Forwarded-For`/`-Proto`) si leggono sempre, da un hop (`ForwardLimit` 1), ma solo dalla rete Docker del progetto, letta all'avvio dalle interfacce del container: il server Node dello stesso progetto. Un altro progetto sulla stessa VPS, su un'altra rete, non è più fidato (prima lo erano tutte le reti private). Il gateway della rete, da cui passa un proxy dell'host verso una porta pubblicata, è fidato solo con `Security.BehindProxy: true`: con le API pubbliche senza proxy un client esterno non sceglie il proprio IP. Prima gli header servivano `BehindProxy: true`, e con `false` tutto il sito finiva nel limite di richieste di un IP, quello del container frontend.
- 429: `Retry-After` arrotondato per eccesso al secondo intero (RFC 9110 §10.2.3), il messaggio nella lingua migliore fra quelle supportate secondo i pesi `q` di `Accept-Language`.
- HSTS mai in Development (RFC 6797 §7.2: non va mandato su http, e in sviluppo `localhost` resterebbe bloccato su https).
- Un rifiuto SMTP 5xx è definitivo (RFC 5321 §4.2.1): la coda non ritenta più (`MailSendException.Permanent`); i 4xx e gli errori di rete sì.
- Upload: le estensioni ammesse sono un elenco (`FileBlobStore.AllowedExtensions`, virtuale: immagini, PDF, documenti d'ufficio, testo, archivi, audio e video); fuori elenco risponde 400 `error_file_type_not_allowed`. Un'immagine jpg, png, gif, webp, avif o bmp deve avere la firma del suo formato nei primi byte, altrimenti 400 `error_invalid_image`.
- `GET /blob/{slug}` manda `Content-Security-Policy: default-src 'none'; sandbox` (anche sul 304): un file caricato aperto nel browser non esegue script. Le immagini raster vanno `inline` col nome dello slug (`.webp` con `webopt`), il resto resta `attachment`; ETag e data di modifica passano a `File()`, così una richiesta `Range` con `If-Range` riceve il pezzo e non l'intero file.
- Login: tolto `MinimumLength` dal validatore e `minLength(8)` dal form. Una lunghezza minima vale per chi sceglie la password, non per chi accede con una password esistente.
- Demo: le credenziali di `AccountService` si verificano con `PasswordHasher.Verify` contro un hash costante e, fuori da Development, si rifiutano finché l'hash è quello della demo. `OptionsValidation` non usa più `ValidateOnStart`: le opzioni le valida già `ValidateEngineOptions`, prima delle migrazioni.

Server Node, header, PWA
- HSTS dal Node soltanto su https e su un host non loopback.
- `trust proxy` di Express di serie segue `Security.BehindProxy` (`true`: loopback, link-local e reti private; `false`: nessuno); `TRUST_PROXY` vince. A chi raggiunge Node senza passare da un proxy fidato si tolgono gli header `x-forwarded-*` prima del render: il motore SSR di Angular non ne prende protocollo, host o porta.
- Permissions-Policy dell'override nella sintassi degli structured field: `self`, `*`, `src` o un'origine `https://host[:porta]`, emessa fra virgolette. `'self'` fra apici singoli, un URL con percorso o un dominio senza schema fermano l'avvio con il nome della feature.
- CSP: `object-src 'none'` di serie (nuovo hash di `security-headers.json`); la CSP statica, senza SSR, non ha più `'unsafe-inline'` negli script (resta in `style-src*`); un override che aggiunge sorgenti a una direttiva `'none'` toglie `'none'`.
- `security.txt` (RFC 9116): `Expires` a 180 giorni, `Canonical` con un `baseUrl` https, altrimenti assente.
- Il server che non riesce ad aprire la porta esce con codice 1, invece di restare in vita senza ascoltare. Il corpo della risposta SSR passa da `stream.pipeline`: un errore o un client che chiude a metà chiudono tutti gli stream.
- La schermata d'errore all'avvio ha il bottone «Ricarica» con un listener: col `onclick` inline la CSP lo rendeva inerte.
- PWA: `ngsw-config.json` mette in cache `/index.csr.html`, la shell che il service worker serve offline (prima non c'era); il controllo di versione manda `ngsw-bypass`; uno stato `unrecoverable` del service worker apre il dialog di aggiornamento.
- `engines`: Node `^24.18.0 || >=26.3.0`, npm `>=11.16.0` (serve ad `allowScripts`). Node 22 non è più supportato.
- `tsconfig.json`: `module: preserve` e `isolatedModules: true`.

Immagini e asset
- `/cdn-cgi/asset` valida `w` per primo (400 su una larghezza non ammessa), manda `Content-Disposition: inline` con nome `<id>.<estensione servita>` e tiene in cache le immagini dei blob per l'impronta dell'URL.
- og:image: ogni ripiego di una pagina che ha dichiarato un'immagine (un formato che sharp non rasterizza, un SVG che non si converte, un file corrotto) diventa la card testuale in JPEG 1200×630, il tipo che la pagina ha già dichiarato in `og:image:type`. Il blob si chiede al backend quando manca la copia in cache, e un blob che il backend non ha risponde 404. Il nome del file è `<titolo-slug>.png|jpg`.

SEO, consenso, lingue
- JSON-LD: una pagina `product` è un `ItemPage` con `mainEntity` verso un nodo `#product` a sé; un `event` diventa un nodo `#event` con `mainEntityOfPage`. Un evento senza `location.address` dà un avviso in console; l'avviso su FAQPage non rimanda più a Search Console (Google non mostra più quel risultato).
- LocalBusiness: con `businessType` dichiarato e `configSEO.jsonld.indirizzo` spento, il deploy avvisa che Google chiede l'indirizzo per il risultato LocalBusiness. L'indirizzo resta una scelta del titolare: con il flag spento non esce.
- BreadcrumbList soltanto sulle pagine che mostrano il breadcrumb. hreflang e BreadcrumbList con URL codificati come nella sitemap.
- Sitemap: `lastmod` normalizzato (W3C Datetime: data sola, o ISO in UTC); un valore non valido si omette con un avviso.
- `llms.txt` nel formato della proposta: `- [titolo](url): descrizione`, con i testi tradotti.
- Due `SupportedLanguages` che si riducono alla stessa lingua (`pt-BR` e `pt-PT`, `it` e `it-IT`) fermano il build.
- Consenso: per ogni categoria si salva un'impronta delle voci di `COOKIE_MAP` (chiave e provider). Se le voci di una categoria cambiano, il banner ripropone quella categoria e le altre scelte restano (EDPB 05/2020: il consenso vale per i trattamenti dichiarati quando è stato dato). Al primo avvio dopo il merge le impronte si annotano sul consenso esistente, senza riproporre niente.
- `ContentLoaderContext.query`: i query param dell'URL in navigazione, senza passare dal `Router`. `LOCALE_STATE_KEY` e `normalizeBcp47` rimossi (`normalizeLangTag` è l'helper), `availableLangs` è in sola lettura. L'interceptor non apre la modale del 401 se la sessione era attiva o è stata respinta: lì vale l'avviso di scadenza.

Accessibilità
- `scroll-padding-bottom` da `--bottomOverlayOffset` (la barra in basso, il banner dei cookie che scrive `--cookieBarOffset`, il torna-su): il focus da tastiera non finisce sotto un overlay (WCAG 2.4.11).
- Sottomenu della navbar come disclosure: su desktop si apre col toggle (click, Invio, Spazio) o al passaggio del mouse, non più al focus; Escape chiude il più interno e lascia aperto il padre; si chiude quando il focus esce. Nessuno spazio fra voce e pannello, dove il mouse lo perdeva.
- `aria-haspopup` tolto da dropdown, sottomenu, selettore lingua e campanellino: annunciava un `menu` ARIA che non c'è. `ContextMenuDirective.isOpen` e `aria-expanded` su `app-action-menu`.
- Menu contestuale: Tab lo chiude e il focus riparte dal trigger; le voci disabilitate restano raggiungibili con `aria-disabled` e non si attivano.
- `app-toggle-icon` dichiara `aria-pressed` soltanto quando il nome non cambia con lo stato; `app-speech-action` non lo dichiara più. Un link esterno di `[appPage]` porta un testo nascosto «apre in una nuova scheda» (tecnica WCAG G201). `app-pdf-action` scarica un PDF della stessa origine e apre in una scheda quello di un'altra.
- Alto contrasto (`forced-colors`): contorno di `:focus-visible`, editor Markdown, controllo segmentato e interruttori a icona restano visibili.
- ESLint controlla anche i template inline dei componenti (`defineConfig`).

Docker, CI, script
- Nuove chiavi `frontend.bind` e `backend.bind` del `.local` (un IPv4): di serie `127.0.0.1` con `Security.BehindProxy: true`, altrimenti `0.0.0.0`. I deploy stampano il bind e, sotto Docker Engine 28, avvisano che una porta su `127.0.0.1` resta raggiungibile dalla rete locale. `setup.mjs` scrive `BehindProxy: true`, come l'esempio.
- `security-headers.override.json` montato in sintassi lunga con `create_host_path: false`: il deploy scrive `{}` se manca, e una cartella con quel nome rimasta da un vecchio deploy lo ferma.
- Immagini: il codice è di root; il backend (UID 1000) scrive soltanto in `/app/uploads` e `/app/db`, il frontend gira con UID/GID 10001.
- Container in sola lettura (`read_only: true`, OWASP Docker Security Cheat Sheet, regola 8): si scrive soltanto nei volumi dichiarati e in `/tmp`, in memoria. Il backend scrive in `/app/db` (e nelle sue sottocartelle, per i dati del progetto) e in `/app/uploads`; il frontend nella cache delle immagini, ora sul volume `image-cache` (`IMAGE_CACHE_DIR` di serie `/app/cache`). La cache si svuota da sola quando parte una nuova versione del server (un deploy): le chiavi seguono già il contenuto dei file, ma non un cambio del codice che li elabora. Fra due riavvii della stessa versione resta calda. La cache di fontconfig va in `/tmp`.
- `deploy.sh` parziale con `--no-deps`; `deploy-release.sh` non riallinea un servizio fissato per digest; `docker builder prune` tiene la cache dell'ultima settimana.
- `backup.sh`: archivi dell'utente che lancia lo script, cartella `0700`.
- Workflow: action fissate allo SHA, `persist-credentials: false`, job `validate-tag` prima dei controlli, concurrency dei controlli separata dalla Release. Gli SHA delle action li aggiorna il template a mano, nessun Dependabot: i figli li ricevono col merge, senza PR automatiche da gestire.
- Demo: `/impostazioni` ha il suo `ImpostazioniComponent` (dati della sessione, uscita, pausa dell'effetto), tolto dall'eject di `setup.mjs`; `public/demo.pdf` per l'esempio di `app-pdf-action`.

**Al merge** (breaking):
- Upload: un'estensione fuori da `AllowedExtensions` ora risponde 400. Chi ne accetta altre fa l'override in `Store/AppBlobStore.cs` (`base.AllowedExtensions` più le sue); un'immagine con l'estensione sbagliata va rinominata.
- `security-headers.override.json`, `permissions-policy`: `"'self'"` diventa `"self"`, un'origine si scrive `https://host[:porta]`, senza percorso. Un valore nel formato vecchio ferma l'avvio.
- Node e npm: fuori da `engines` `npm install` si ferma (`engine-strict`); aggiornare `.nvmrc` locale, CI e macchina di build.
- `isolatedModules`: un tipo riesportato si scrive `export type { … }`, altrimenti `tsc` si ferma.
- CSS di progetto sui sottomenu: `.dropdown-submenu:hover` e `:focus-within` diventano `.dropdown-submenu.expanded`.
- CSS di progetto sul menu contestuale: `.context-menu-item:disabled` diventa `.context-menu-item.disabled` (o `[aria-disabled="true"]`): le voci non hanno più l'attributo `disabled`.
- `Security.BehindProxy`: il rate limiting ora conta il visitatore anche con `false`; nel backend decide soltanto se fidarsi del gateway (un proxy dell'host verso il backend pubblico). Con `true` il Node si fida delle reti private (`trust proxy`) e le porte escono su `127.0.0.1`: senza un proxy sulla stessa macchina, `false` o `frontend.bind: "0.0.0.0"`.
- Una cartella `security-headers.override.json` rimasta da un vecchio deploy si toglie a mano; al suo posto il deploy scrive il file `{}`.
- Due lingue che si riducono alla stessa in `SupportedLanguages` fermano il build: se ne tiene una.
- Consenso: dopo il merge nessuno rivede il banner; da lì ogni voce aggiunta, tolta o con un provider diverso in `COOKIE_MAP` lo ripropone per la sua categoria.
- `frontend.bind` e `backend.bind` nascono assenti: valgono i default sopra. Chi pubblicava la porta su tutte le interfacce con `BehindProxy: true` imposta `"0.0.0.0"`.

### Seconda revisione completa: sicurezza, sessione, lingua, immagini, deploy parziali, release

Sicurezza
- `/assets/files` si leggeva lo stesso con `/assets//files/…`, `/assets/%66iles/…` o le maiuscole: il blocco ora confronta il percorso decodificato e normalizzato, come lo risolve il server statico. Un indirizzo con una codifica percentuale non valida risponde 400 su qualunque percorso.
- Le risposte `/api` portavano l'HSTS di serie di ASP.NET (30 giorni, senza sottodomini) e il browser sostituiva quella del sito: il backend emette ora quella di `security-headers.json`. `X-Request-Id` resta anche sulle risposte d'errore.
- Le chiamate al backend fatte durante il render SSR, da `/cdn-cgi/asset` e dalle anteprime og portano l'IP del visitatore (`X-Forwarded-For`): prima contavano tutte sull'IP del container frontend e un crawler bastava a mandare in 429 l'intero sito. `/cdn-cgi/asset` scarta gli id malformati prima di chiamare il backend e ricorda per un minuto quelli assenti; `security.txt` resta in memoria 5 minuti.
- `POST /diagnostics/ui-fault` ha un limite di 10 richieste al minuto per IP, e il webhook degli errori raggruppa le ripetizioni identiche in un minuto (campo `occurrences`, riepilogo «×N»).
- Una direttiva CSP aggiunta da `security-headers.override.json` che il template non ha (es. `media-src`) parte ora dalle sorgenti della sua catena di ripiego invece che dalle sole dell'override: prima bloccava anche i file del sito. Stesso principio per Permissions-Policy (una feature nuova parte da `self`).
- Gli endpoint demo di `BaseController` non accettano più testo libero né un indirizzo email: il ping manda una chiave fissa alla sola connessione del chiamante, l'import notifica solo il chiamante.
- `app-pdf-action` non apre né scarica URL non sicuri (`javascript:`, `data:`, `//host`).
- CI con permessi in sola lettura; la Release passa tag e URL agli script via `env`, accetta solo tag `vX.Y.Z` e fa girare l'intera CI sul commit del tag prima di costruire: prima bastava un commit verde su cui i controlli erano saltati per filtro dei percorsi.

Sessione, lingua, navigazione
- Ricaricare una pagina riservata con un token valido portava al login: la sessione si ripristinava dopo il controllo della rotta.
- Il controllo periodico della versione cercava `/index.html`, che in produzione non esiste: senza service worker l'aggiornamento non veniva mai proposto, e ogni scheda faceva un render SSR della 404 ogni 10 minuti. Ora legge `/index.csr.html`.
- Un cambio di lingua interrotto da una navigazione verso la pagina già aperta lasciava l'interfaccia nella lingua sbagliata: a ogni navigazione conclusa la lingua si riallinea alla rotta attiva.
- Una sessione respinta dal server (401) è trattata come una scadenza: avviso e, da una pagina riservata, ritorno al login.
- Breadcrumb e `BreadcrumbList` perdevano un livello nelle lingue con prefisso.
- Il guscio (footer, copyright) si compone dopo il primo catalogo di traduzioni, non più con le chiavi nude.
- `api_resource` non riparte più a ogni riconnessione dello stream delle notifiche; con `{ auth: false }` una risorsa pubblica non riparte nemmeno al login (`/identity` la usa).
- Il focus va su `<main>` solo quando cambia la pagina, non per un cambio di query o di ancora.
- Con una lingua regionale (`pt-BR`) il backend rispondeva nella lingua di default: ora vale come `pt`, come nel frontend.

Componenti
- I bottoni «leggi» (`app-speech-action`) non condividono più lo stato, e chiuderne uno non ferma la lettura di un altro.
- Aprire un pannello (dropdown, campanellino) chiude gli altri pannelli aperti che non lo contengono; il menu contestuale chiuso con un clic fuori lascia il focus dove l'utente l'ha messo.
- Il sottomenu della navbar su desktop annuncia lo stato aperto (`aria-expanded`, `aria-controls`); «Torna su» non lascia il focus su un bottone sparito; lo sfondo animato resta fermo finché il banner dei cookie è aperto (WCAG 2.2.2).
- Id generati per richiesta (`injectUniqueId`, `services/unique-id.service.ts`): in SSR non crescono più da una richiesta all'altra.

Immagini e server
- Le foto con orientamento EXIF (da telefono) uscivano coricate in `/cdn-cgi/asset`, nelle og:image e nelle immagini `webopt` del backend. Le copie in cache cambiano chiave ed ETag e si rigenerano. Un AVIF con `webopt` si serve originale (SkiaSharp non lo decodifica).
- Gli stream delle notifiche attraverso il proxy `/api` non vengono più chiusi dal timeout del proxy; lo spegnimento chiude gli stream aperti dopo 5 secondi invece di aspettare il timeout.
- Il redirect verso l'host canonico usa lo schema di `FRONTEND_BASE_URL`; `llms.txt` codifica gli indirizzi come la sitemap.
- Una mail inviata non parte più due volte se la chiusura della connessione SMTP fallisce.

Deploy e template
- `deploy-release.sh --frontend` (o `--backend`) aggiornava anche l'altro servizio, senza backup: ora l'altro lato tiene la versione in esecuzione (`RELEASE_TAG_FRONTEND`/`RELEASE_TAG_BACKEND`, con ripiego su `RELEASE_TAG`).
- `NG_ALLOWED_HOSTS`, `TRUST_PROXY`, `PREVIEW_CRYPTO_SECRET` e `IMAGE_CACHE_*`/`IMAGE_JOBS_MAX` esportate prima del deploy arrivano al frontend; `NG_ALLOWED_HOSTS` si somma a `frontend.hostname`.
- `:latest` si pubblica solo per il tag più alto; `release.env` non ha più `RELEASE_REPO`.
- `node setup.mjs` imposta il driver `merge=ours` anche su un secondo clone già battezzato; il commit iniziale non passa dalla shell e i controlli comprendono il build del backend.
- Gli archivi di `backup.sh` sono leggibili solo da root; un `docker compose up` a mano monta il file effettivo dell'ultimo deploy e senza quel file si ferma.
- Il build Docker del frontend non scarica più Chrome (`PUPPETEER_SKIP_DOWNLOAD`). Il workflow della CI si chiama ora `controlli-automatici.yml` (stesso nome visualizzato).

**Al merge** (breaking):
- I metodi blob (`getBlob`, `getBlobUrl`, `uploadBlob`, `uploadBlobs`) stanno in `BaseApiService`: `api.service.ts` è `merge=ours` e prima un figlio non riceveva quelli nuovi. Chi li ha ancora nel proprio `api.service.ts` li toglie (con i path `blob` dell'oggetto `API`), o li marca `override` se li ha personalizzati.
- Fermano il build: un figlio `requiresAuth: false` sotto un contenitore riservato; un tag lingua malformato; `DefaultLanguage` fuori da `SupportedLanguages` (ferma anche il backend).
- `Notifications.HeartbeatSeconds`, `Notifications.ReconnectDelaySeconds` e `Mail.TimeoutSeconds` oltre 300 fermano l'avvio.
- `frontend/package.json`: `@types/express` passa in `devDependencies`, `allowScripts` va allineato al proprio lockfile (`npm install-scripts ls`).
- Chi tiene gli endpoint demo nel proprio `BaseController` (al merge vince il figlio) riporta a mano la chiusura dei parametri `message`/`email`.

### Deploy e CI: Node giusto per Angular 22, gate della release vero, cache del build, release coi font

- `deploy.sh` e `public-test.sh` costruiscono con `--pull`: una VPS con un `node:24-alpine` vecchio in cache (sotto la 24.15, che Angular 22 rifiuta) riscarica la base invece di fallire nel build. Il `Dockerfile` del frontend copia `.npmrc` prima di `npm ci`, così `engine-strict` vale anche nel container; `engines.node` dice quello che Angular accetta (`^22.22.3 || ^24.15.0 || >=26`).
- `FRONTEND_BASE_URL` e `BR1_PROJECT_JSON` arrivano al `Dockerfile` subito prima del build: prima stavano sopra `npm ci` e una modifica a `global-settings.json` (a ogni release cambia almeno la versione) rifaceva installazione e lint. `BR1_PROJECT_JSON` porta le sole sezioni che il build legge (`project`, `Localization`, `site`, `Features`, `Api`), calcolate in un punto solo (`br1_project_json` in `br1-config.sh`) che usa anche la Release.
- Il gate della Release accettava il run della CI partito sul tag stesso, verde perché tutti i job lì sono saltati. Ora vuole un run verde di un push sul branch di default.
- La Release non metteva `fonts/` nel bundle: in modalità release i font di progetto sparivano e sito e og:image tornavano al font di sistema.
- `deploy-release.sh` con i file sceglie solo i `.tar.gz` del tag che installa (prima, se mancava, prendeva il primo in ordine alfabetico, spesso una versione vecchia) e dopo il `docker load` controlla che ci siano le immagini attese.
- Controllo dei segreti, stato del mailer, controllo delle porte e riallineamento dei container stanno in `br1-config.sh`, condivisi dai due deploy (prima copiati): la release guadagna gli ultimi due. Una `SecretKey` uguale al segnaposto con il login spento non ferma più il deploy, e con il login acceso dà un errore solo, non due.
- `backup.sh` lanciato da cron legge `Backup.Retention` anche dal `.local`, come il deploy e come la Privacy Policy.
- CI: tolto il secondo build di produzione del job frontend (lo fa già `tsc-check.sh`); il pre-scaldamento della cache Docker usa gli stessi argomenti dei test live, che così la trovano. Action della Release allineate a quelle della CI, `nginx:1.28-alpine` nel test pubblico, gitleaks a versione fissa.
- Il controllo i18n della CI normalizza le lingue come il runtime: con `pt-BR` in `SupportedLanguages` cercava `basic.pt-BR.json` e falliva, mentre il sito carica `basic.pt.json`. A fine deploy i comandi suggeriti per log e stato portano le variabili del compose e funzionano anche in una shell nuova.

**Al merge** (breaking): `project`, `Localization` e `site` nel `global-settings.local.json` fermano build e deploy, come già `Features` e `Api`: vanno in `global-settings.json`. In produzione erano già ignorati dal build Docker, che legge il solo file base.

### Il server SSR: sitemap rivalidata davvero, immagini mai a metà, configurazione rotta che si fa vedere

- In Docker il backend avvisa il frontend di rigenerare la sitemap con `POST http://frontend:3000/internal/revalidate-sitemap`, ma il controllo dell'host rispondeva 421 prima della rotta: la sitemap restava vecchia fino alla scadenza di 7 giorni. La rotta ora salta il controllo dell'host, come `/health`; resta protetta dalla chiave API. Una rivalidazione durante un calcolo in corso non viene più sovrascritta dal risultato vecchio.
- Le immagini ridimensionate (`/cdn-cgi/asset`, `/cdn-cgi/preview`) si scrivono su un file temporaneo e poi si rinominano: una seconda richiesta durante la scrittura, o un job interrotto, non servono più un file a metà, che per i blob il browser teneva per un anno. Un id assente da `mapping.json` non rilegge più il file a ogni richiesta (si rilegge solo se cambia).
- Un percorso con lettere accentate rispondeva 404 dal server, pur con la pagina giusta, e perdeva `X-Robots-Tag`; nella sitemap gli indirizzi accentati non erano codificati. Gli host ammessi si confrontano in minuscolo (`MioSito.it` passava il controllo del server e poi Angular rispondeva 400).
- Un `global-settings.json`, un `.local`, un `security-headers(.override).json` o un `BR1_PROJECT_JSON` esistente ma non valido fermano l'avvio o il build con il nome del file, invece di essere ignorati (il sito usciva chiamato «App», o senza chiave API, o senza il dominio aggiunto alla CSP). Una sola funzione li legge, `readSettingsFile` in `scripts/config/settings-file.ts`. `generate:statics` senza nessun file di impostazioni si ferma.
- Il proxy del dev server senza `Security.ApiConfig.Keys` non parte, con un messaggio; prima mandava una chiave inventata e ogni chiamata rispondeva 401. `generate-icons` non nasconde più un errore di `sharp` copiando la favicon.
- Il tetto di 1 MB alle risposte lette da `HttpClient` durante il render (valore di serie di Angular 22) è dichiarato in `app.config.server.ts`; una richiesta che fallisce con status 0 (backend irraggiungibile, risposta oltre il tetto) lascia una riga `[SSR http]` nel log.
- Le lingue del server vengono da `environment.ts`, come rotte e sitemap, invece di rileggere il file montato con regole sue.

**Al merge** (breaking): un file di impostazioni non valido, prima tollerato, ora ferma; `docker compose build` lanciato a mano senza passare dagli script di deploy si ferma perché manca `BR1_PROJECT_JSON`. Alcuni export interni del server e degli script, mai importati fuori dal proprio file, non sono più esportati.

### Backend: timeout nei log, revoca della sessione asincrona, mail spenta che non accetta in coda

- Un timeout delle chiamate HTTP del backend (notifica della sitemap, webhook degli errori) era scambiato per uno spegnimento e non lasciava traccia: ora finisce nel log. Lo stesso per l'invio delle email in coda.
- Il worker dei task in background e quello degli errori chiudono lo scope in modo asincrono: un servizio di progetto che implementa solo `IAsyncDisposable` fermava il backend.
- `IEmailQueue.TryEnqueue` risponde `false` con la mail spenta, invece di accettare e scartare il messaggio dopo.
- `ISessionRevocation` è asincrona: `IsRevokedAsync` e `RevokeAsync`, con `CancellationToken`. Prima `CachedSessionRevocation` leggeva il database in modo sincrono sul thread della richiesta. Con lo stato in cache la risposta resta immediata.
- Una configurazione con valori fuori dai limiti ferma l'avvio prima delle migrazioni del database, non dopo.
- Gli stream delle notifiche aperti insieme da uno stesso IP hanno un tetto (`Security.ApiConfig.RateLimiting.StreamConnections`, 20 di serie; oltre, 429): prima un client poteva aprirne migliaia con la sola chiave API. `POST /diagnostics/ui-fault` accetta al più 64 KB.
- `FileUtils.ReadStaticFileAsync` tiene in cache anche un file assente (prima ogni `GET /identity` senza file cercava sul disco e lanciava un'eccezione), con chiave `engine-data:{nome}`. La cache dei blob ridimensionati non perde più la deduplica dei lavori in corso. Il 401 della chiave API è tradotto come gli altri errori; il log di ogni `GET /blob` passa a Debug.
- Un file dati localizzato (`{ "it": "…", "en": "" }`) con la traduzione vuota ripiega sulla lingua di default, come per una lingua assente: prima la pagina in inglese mostrava il campo vuoto.

**Al merge** (breaking):
- Chi estende `CachedSessionRevocation`: `LoadState(key)` diventa `Task<AccountSessionState?> LoadStateAsync(string key, CancellationToken ct)` e `SaveValidFrom(key, validFrom)` diventa `Task SaveValidFromAsync(string key, DateTimeOffset validFrom, CancellationToken ct)`, con le versioni asincrone di EF (`CreateDbContextAsync`, `FirstOrDefaultAsync`, `ExecuteUpdateAsync`). `RevokeAccount(id)` diventa `await RevokeAccountAsync(id, ct)`; `Forget(id)` non cambia.
- Chi chiama la revoca: `_revocation.Revoke(User)` diventa `await _revocation.RevokeAsync(User, ct)`. Chi implementa `ISessionRevocation` da zero rinomina in `RevokeAsync`/`IsRevokedAsync`.
- Chi svuotava a mano la cache di un file dati con `cache.Remove("nome")`: la chiave è ora `engine-data:nome` (meglio `forceReload: true`).  `BoundedByteCache.TryGet`/`Set` sono privati (resta `GetOrCreateAsync`).

### Frontend: lingua delle pagine d'errore, sessione sulle pagine annidate, link esterni, campi d'errore in OnPush

- Una pagina d'errore (`/error/…`) riportava tutto il sito alla lingua di default: ora resta nella lingua in cui si navigava. Se una navigazione verso un'altra lingua fallisce dopo il cambio (un `contentLoader` che lancia), la lingua torna quella della pagina su cui si resta.
- Alla scadenza della sessione, una pagina riservata annidata (o sotto un contenitore riservato) non riportava al login: ora conta ogni livello della rotta (`requiresAuth` in `route.data`).
- `[appPage]` su una pagina dichiarata come esterna navigava dentro l'app verso un indirizzo inesistente: ora apre l'URL, in una nuova scheda di serie (`target` per cambiarlo). Per le pagine interne l'`href` lo calcola `RouterLink`, base href e query comprese.
- `app-field-error` e `[appFieldError]` seguono lo stato del controllo da `control.events`: il messaggio compare anche quando lo stato cambia fuori da un evento del template (validatore asincrono, errore del server dopo un `await`). `app-field-error` torna OnPush.
- Le immagini dei QR (e del lightbox) liberano il proprio blob URL quando lo sostituiscono o spariscono; prima ogni ridisegno ne lasciava uno in memoria, e a ogni navigazione si revocavano tutti, anche quelli ancora mostrati. `AssetService.revoke(rawUrl)` rilascia un URL di `getUrlFromBlob`.
- Il controllo degli aggiornamenti di versione parte anche senza il consenso ai cookie tecnici facoltativi (senza, il service worker non c'è e il controllo periodico è l'unico canale).
- Menu, breadcrumb e link di login sanno qual è la pagina corrente da `Router.lastSuccessfulNavigation` (helper `injectIsPathActive` in `utils/route-active.ts`) invece di `Router.isActive`, deprecato, e di una sottoscrizione per link; il breadcrumb segue anche i parametri. Scroll e resize del pulsante «torna su» e dell'effetto di sfondo non ridisegnano più l'app a ogni evento.
- Contatti, azioni e «mi piace»/preferiti condividono un template per famiglia (`components/base/*.html`); like e favorite non chiedono più `defaultLabelKey`. Icone `fa-regular` (non caricate) diventano `fa-solid`.

**Al merge** (breaking):
- Tolte le classi globali `.shake-on-hover`, `.zoom-on-hover` e l'altezza 80vh imposta a ogni `.carousel-item`: chi le usava le definisce nei propri stili.
- `brandColors`, `detectSocialKey`, `socialIcon` si importano da `components/social-link/social-networks.ts`, non più da `social-link.component.ts`.
- `FieldErrorDirective.showError` e `describedBy` sono signal: da codice si leggono con `()`.
- `injectCurrentUrl` (in `routing.ts`) non esiste più: `injectIsPathActive` per sapere se un percorso è quello corrente.
- Un figlio che chiama `AssetService.getUrlFromBlob` da sé rilascia l'URL con `revoke` quando non serve più: non lo fa più la navigazione.

### `app-paged-list` carica con `resource()`

La lista a pagine non tiene più a mano contatore delle richieste, stato di caricamento e attesa del render sul server: li fa la `resource` di Angular, stabile dalla 22. Comportamento invariato: risposte superate scartate, dati di prima tenuti durante il caricamento e dopo un errore, ritorno all'ultima pagina se l'elenco si accorcia, scroll a dati disegnati. `reload()` chiesto durante un caricamento lo sostituisce, come prima.

`PageRequest` ha in più `signal`, un `AbortSignal` che si interrompe quando la risposta non serve più: passato a `fetch`, chiude anche la richiesta.

**Al merge**: niente da fare.

### Angular 22 e TypeScript 6

Il frontend passa da Angular 21 a 22.3 e da TypeScript 5.9 a 6.0 (angular-eslint 22). Restano Node 24 e zoneless. `HttpClient` su fetch e idratazione incrementale sono ora di serie: `withFetch()` e `withIncrementalHydration()` escono da `app.config.ts`. `tsconfig.json` perde `downlevelIteration` e `baseUrl` con gli alias `@core`/`@shared`/`@layout`/`@env`, deprecati da TypeScript 6 e non usati.

I componenti dell'Engine diventano OnPush, il nuovo default di Angular: lo stato che mostrano sta già in signal e input. `app-field-error` dichiara `ChangeDetectionStrategy.Eager` (prima `Default`, ora deprecato), perché legge lo stato del controllo di un form reattivo, che non è un signal.

**Al merge** (breaking, nel codice di Dominio):
- Un componente senza `changeDetection` diventa OnPush: si aggiorna quando cambia un signal o un input che legge, o su un evento del suo template. Un campo normale cambiato dopo un `await`, un timer o una sottoscrizione non si vede più finché non succede altro. Per tenere il comportamento di prima: `changeDetection: ChangeDetectionStrategy.Eager`; meglio ancora, lo stato in un `signal`.
- Nei template `a?.b` vale `undefined`, non più `null`, quando `a` manca: un confronto `=== null` su quell'espressione cambia esito.
- Un `canMatch` di progetto riceve un terzo parametro; il router eredita i parametri della rotta padre sempre (`paramsInheritanceStrategy: 'always'`).
- Il codice TypeScript di progetto compila con TypeScript 6.

### Il deploy sostituisce la configurazione solo dopo il preflight; il backup copia il database acceso senza perdere scritture

`deploy.sh` e `deploy-release.sh` scrivevano `.br1-settings.effective.json` prima del preflight: un preflight fallito lasciava sul disco la configurazione nuova sotto ai container vecchi, che la rileggevano al primo riavvio. Ora la configurazione unita va in un file candidato e prende il posto dell'effettiva solo a preflight riuscito. I container si ricreano anche quando cambia un file montato oltre alle impostazioni: `security-headers.override.json`, i font in `fonts/`, il file `hostingInfo` (prima un font nuovo restava fuori finché non cambiava altro). Una chiave `deploy-istanza` scritta con le maiuscole ferma il deploy con un messaggio, invece di essere ignorata.

`backup.sh` archiviava `db-data` con `tar`: con SQLite in WAL le scritture ancora nel file `-wal` potevano mancare o arrivare a metà. Ora i database passano dall'API di backup di SQLite (copia coerente, come l'utente proprietario dei dati), gli altri file restano copiati come prima.

Il servizio di consegna registra un avviso anche quando l'email di ripiego non entra perché la coda è piena, invece di perderla in silenzio.

**Al merge**: niente da fare.

### Il server non resta appeso e non tace gli errori

- Durante il render sul server ogni richiesta HTTP ha un tetto, lo stesso del proxy `/api` (`PROXY_TIMEOUT_MS`): un backend che non risponde fa uscire la pagina d'errore con «Riprova» come un 504, invece di tenere ferma la richiesta senza limite.
- I cataloghi delle traduzioni, in SSR, si leggono dal build su disco (una volta per processo) invece che via HTTP dall'host pubblico del sito.
- Il backend controlla all'avvio i numeri della configurazione (durata del token, soglie del rate limit, porta e timeout della mail, qualità `webopt`, intervalli delle notifiche) con gli stessi limiti dello schema: un valore fuori intervallo ferma l'avvio con il nome del campo, invece di un errore più tardi o di un comportamento strano.
- Si leggono nei log: un `contentLoader` che fallisce per un errore che non è dell'API, un'immagine che il backend non serve (5xx o irraggiungibile), un host rifiutato con 421 (una volta per host, con l'indicazione di `frontend.hostname`).
- Il controllo della `SecretKey` sta in un punto solo, con gli stessi messaggi all'avvio e alla firma.

**Al merge**: niente da fare. Un `global-settings.local.json` con un numero fuori dai limiti dello schema, prima tollerato, ora ferma il backend con il campo da correggere.

### Client API con PUT e DELETE, link troncabili, aggiornamento rimandato davvero

- `BaseApiService` ha `api_put` e `api_delete`, e `api_post` accetta `params` per i query param.
- `app-link-badge` e i contatti che lo usano (mail, PEC, telefono, Telegram, WhatsApp, social) hanno `[truncate]`: il testo resta su una riga con i puntini invece di andare a capo; il testo intero resta nel tooltip.
- Rimandare l'aggiornamento di versione nascondeva per sempre quelli successivi arrivati dal service worker. Ora si salta solo la versione rimandata; una nuova si ripropone.
- Il guscio (`app.component.ts`) è del template, come navbar e footer; la documentazione lo elenca fra i file Scaffold.
- Pulizie senza effetti visibili: timer di riconnessione delle notifiche e listener del tema rilasciati alla distruzione, misure della navbar dopo il disegno (`afterNextRender`), pagina delle policy con `resource()` al posto di effect e sottoscrizioni manuali.

**Al merge**: niente da fare.

### La lingua la decide il router, prima del primo render; il browser non ripete le richieste del server

Prima la lingua si allineava in tre punti (`languageSyncGuard`, un effect in `PageBaseComponent`, uno in `ErrorComponent`) e header e footer si componevano nell'inizializzatore dell'app, nella lingua di default. Al primo caricamento di una pagina in un'altra lingua il guscio nasceva nella lingua sbagliata e si correggeva dopo, e il footer poteva perdere e ritrovare in fondo i gruppi dell'identità. Ora c'è un punto solo, `languageResolver`, sul nodo che `routing.ts` crea per ogni lingua, con `withEnabledBlockingInitialNavigation()`: la prima navigazione finisce prima che l'app si disegni. È un resolver, quindi gira dopo i guard: una navigazione respinta non cambia lingua. Ogni nodo ha la sua `**`, quindi `/en/pagina-inesistente` è un 404 in inglese. `ShellNavService` è un `resource` sulla chiave (lingua, login, identità), senza contatori né stato passato a mano.

Il README prometteva già che le GET fatte in SSR arrivassero al browser con la cache HTTP di Angular, ma la cache non colpiva mai: il server chiamava `http://backend/x`, il browser `/api/x`, e le chiavi non coincidevano. Ogni pagina resa dal server ripeteva nel browser le sue richieste (contenuto, identità, API del menu). Ora entrambi chiamano `/api/x`, il backend accetta il prefisso (`UsePathBase`) e `HTTP_TRANSFER_CACHE_ORIGIN_MAP` allinea le origini. Il prefisso sta in `global-settings.json` (`"Api": { "Prefix": "/api" }`), letto da build, Node SSR, proxy di sviluppo e backend: assente vale `/api`. Come `Features`, nel `.local` o in una variabile d'ambiente ferma build, deploy o backend, e un prefisso che coincide con una lingua, una pagina, un percorso del server Node o una rotta del backend li ferma allo stesso modo.

Le pagine non rese dal server (`requiresAuth`, il 404) mostrano una rotella a tema, dentro `<app-root>` di `index.html`, invece di una pagina bianca.

**Al merge**: niente da fare, arriva tutto dal template. Cosa cambia, per chi usa queste API dell'Engine nel proprio codice:
- `languageSyncGuard` non esiste più: la lingua è già a posto quando partono i resolver delle pagine.
- Le rotte di ogni lingua stanno sotto un nodo (`path: ''` per la lingua di default, `path: 'en'` per le altre), con la `**` come ultimo figlio; `route.data.lang` resta ereditato.
- `BaseApiService.resolveUrl` restituisce un URL assoluto anche nel browser (`https://sito/api/x`).
- `ShellNavService.resolve(lang)` diventa `refresh()`, senza argomento: ricompone il guscio nella lingua corrente (es. dopo aver cambiato i dati di un menu che viene da un'API).
- Il bootstrap aspetta header e footer per al più 5 secondi (`SHELL_READY_TIMEOUT_MS`), poi la pagina parte col menu vuoto.
- `authGuard` senza pagina di login non cambia più lingua prima della modale: il messaggio esce nella lingua della pagina da cui si parte.

### Il deploy applica ogni cambio di configurazione, non solo una nuova ApiKey

`deploy.sh` e `deploy-release.sh` ricreavano i container con un'immagine invariata solo se l'ApiKey era cambiata. Un'altra modifica a `global-settings(.local).json` letta all'avvio (`Features`, `Api.Prefix`, `Mail`…) lasciava il backend in piedi con la configurazione vecchia, mentre il frontend, ricompilato, usava già la nuova: con un prefisso nuovo ogni chiamata SSR rispondeva 404. Ora l'impronta del file montato (`BR1_SETTINGS_FINGERPRINT`) sta nell'ambiente dei due servizi in `docker-compose.yml`: quando cambia, `up` ricrea il container anche con l'immagine invariata, e in un deploy parziale l'altro lato passa da `up --no-deps`, che lo ricrea solo se serve. Il confronto è con la configurazione con cui il container è stato creato, non con il deploy precedente: anche un deploy interrotto a metà si riallinea al successivo. **Al merge**: niente da fare.

### Testo secondario a 7:1, con un gradino prima di nero o bianco

Il testo secondario (`--bs-secondary-color`, didascalie, date) punta a 7:1 (AAA) invece di 4.8:1, perché compare in piccolo. Se la tinta non ci arriva su tutte le superfici scende a 4.8:1 come gli altri testi, e solo dopo a nero o bianco: senza il gradino una palette difficile lo renderebbe identico al testo principale. **Al merge**: il tema si ricompila da sé; il testo secondario esce un po' più contrastato, niente da fare.

### Il titolare della Privacy non è un controllo di build

Nome e recapito del titolare in `backend/data/identity.json` non fermano più il build: l'identità è dato runtime (`GET /identity`) e può arrivare da un `IIdentityStore` o da `ComposeIdentityAsync`. Senza dati la sezione identità della Privacy composta dall'Engine non compare; il pre-lancio di `deploy.sh` avvisa se mancano nel file, senza bloccare. **Al merge**: niente da fare.

### `liveAudit`: gli audit live su una pagina che vive di un query param

Gli audit live (Pa11y, Lighthouse) aprono ogni pagina SSR pubblica al suo percorso nudo. Una pagina che legge il contenuto da un query param, e senza risponde 404 come deve, li faceva fallire. Ora la pagina dichiara `liveAudit: { query: { … } }`, valori d'esempio con cui l'audit la apre e la controlla davvero, oppure `liveAudit: false` per toglierla dagli audit.

**Al merge**: niente da fare, salvo per una pagina così, che ora può dichiararlo.

### Lock con le peer dependency

Il `package-lock.json` del giro di aggiornamenti qui sotto era stato scritto senza le peer dependency (`@popperjs/core`, `@emnapi/*`), e `npm ci` in CI si fermava. **Al merge**: un progetto con dipendenze sue rilancia `npm install` in `frontend/` (senza `--legacy-peer-deps`) e committa il lock.

### Dipendenze aggiornate, Angular 21 e .NET 9 invariati (breaking)

Un giro di aggiornamenti che lascia ferme le due basi: Angular resta alla 21 (con TypeScript, vitest e angular-eslint che ne dipendono) e il backend resta su `net9.0`. Il resto passa all'ultima versione.

| Pacchetto | Prima | Ora | Cosa cambia per il progetto |
| :--- | :--- | :--- | :--- |
| MailKit | 4.17 | 5.0 | Dipende da `MimeKit.Core` invece di MimeKit completo, quindi non porta più `System.Security.Cryptography.Pkcs` 8.0.1 (CVE-2026-84008, gravità alta). L'Engine è già adattato (`SendAsync` prende una `SendRequest`). |
| SkiaSharp (+ NativeAssets Linux) | 3.119 | 4.159 | Nessuno: il ridimensionamento di `GET /blob/{slug}?webopt=true` è invariato. |
| `Microsoft.*` | 9.0.20 | 9.0.23 | Nessuno: ultime patch della 9. |
| FluentValidation | 12.1 | 12.2 | Nessuno. |
| `@fortawesome/fontawesome-free` | 6.7 | 7.3 | Vedi sotto. |
| `marked` | 15 | 18 | Nessuno: su tutti i Markdown del repo l'HTML è identico, salvo spazi attorno all'HTML grezzo, che le pipe scartano. |
| `http-proxy-middleware` | 3 | 4 | Nessuno: il proxy `/api` riscrive ancora `X-Forwarded-*`, inietta la chiave, regge lo stream SSE e risponde 502 a backend spento. |
| `jsdom`, `json-schema-to-typescript` | 29, 15 | 31, 16 | Nessuno: `npm run generate:types` produce gli stessi tipi. |
| Angular `21.2.x`, Bootstrap, express e il resto | | ultima patch o minor | Nessuno. |

Font Awesome 7 imposta la famiglia del glifo con una variabile CSS ereditata, e `.fab` è il suo alias delle icone dei marchi. L'Engine usava `.fab` anche per i bottoni flottanti («torna su», riapertura del banner cookie, pausa dell'animazione), che così passavano il font dei marchi alle icone `fa-solid` al loro interno: quadratini al posto del glifo. La classe dei bottoni flottanti è ora `.btn-floating`; il gruppo `fab` del design system (`fab.tornaSuSoglia`, `fab.cookie`) non cambia. Con la 7 le icone hanno di serie larghezza fissa: `fa-width-auto` le riporta alla larghezza naturale.

**Al merge**: un elemento del progetto con la classe `fab` per avere l'aspetto del bottone flottante dell'Engine usa `btn-floating`. Le icone del progetto vanno guardate una volta con Font Awesome 7: un nome che la 7 non ha più si vede come quadratino. Per controllarle tutte: `grep -rhoE "\bfa-[a-z0-9-]+" frontend/src | sort -u` e cercare ogni nome in `node_modules/@fortawesome/fontawesome-free/css/all.css`. Chi usa MailKit o SkiaSharp direttamente nel proprio codice legge le loro note di versione; chi passa dagli helper dell'Engine non ha niente da fare.

### Componenti dell'Engine con le API attuali di Angular

`standalone: true` tolto ovunque (è il default da Angular 19), `PagedListComponent` legge i template con `contentChild()` invece di `@ContentChild`, e le direttive del lightbox dichiarano attributi ed eventi nel campo `host` invece che con `@HostBinding`/`@HostListener`. Nel backend lo storico delle notifiche usa il tipo `Lock` di .NET 9. Comportamento invariato, provato nel browser (lightbox con tastiera e focus di ritorno, cambio pagina della lista). **Al merge**: nessuno.

### Gli helper trasversali in `core/engine/utils/` (breaking)

Le funzioni che non appartengono a una funzione del sito (escape, lingue, URL, testo, numeri, scorrimento, viewport, contatti) stavano sparse nella radice di `core/engine/`, in `components/utils/` (un file solo) e in `services/` (dove `validation.ts` non era un servizio). Ora stanno tutte in `core/engine/utils/`, un file per tema, come funzioni esportate: nessuna classe `Utils` e nessun file indice, così il bundle porta solo ciò che una pagina usa. Nomi ed export non cambiano, cambia solo il percorso. Restano accanto alla loro funzione i moduli che ne fanno parte (`identity-format.ts`, `login-return.ts`, `services/sitemap-xml.ts`). Le regole della cartella (cosa ci entra, cosa no, come si aggiunge un helper) sono in ENGINE.md «Helper condivisi».

| Prima (`core/engine/…`) | Ora (`core/engine/utils/…`) |
| :--- | :--- |
| `breakpoints`, `dismiss`, `input-parsers`, `scroll`, `text-fold` | stesso nome |
| `components/utils/contact-url` | `contact-url` |
| `services/validation` | `validation` |
| `pipes/markdown-url-safety` | `url-safety` |

**Al merge**: un import del progetto verso uno di questi file non compila più. Si corregge il percorso, nient'altro: `core/engine/text-fold` diventa `core/engine/utils/text-fold`, e così gli altri della tabella. Per trovarli: `grep -rnE "core/engine/(breakpoints|dismiss|input-parsers|scroll|text-fold|components/utils/contact-url|services/validation|pipes/markdown-url-safety)'" frontend/src`.

### `isSafeLinkUrl`/`isSafeImageUrl` leggono l'indirizzo come il browser (sicurezza)

I due controlli guardavano la stringa grezza, mentre il browser, prima di cercare lo schema, decodifica i riferimenti a carattere di un attributo, toglie spazi e caratteri di controllo ai bordi e tabulazioni e a capo ovunque. Così `\x01javascript:…`, `java\tscript:…` e, dentro un Markdown, `[x](&#106;avascript:…)` o `[x](javascript&colon;…)` sembravano senza schema e passavano. Nelle pagine del template non diventavano eseguibili, perché le pipe Markdown finiscono in `[innerHTML]` e il sanitizer di Angular li ferma; un progetto che usava i due controlli per scrivere un link fuori da quel percorso era esposto. Ora l'indirizzo è normalizzato come fa il browser, anche `\` vale `/` (quindi `\\altro-host` è rifiutato come `//altro-host`), e un valore che non è una stringa è rifiutato. Provato con 1.870 indirizzi generati confrontati con `new URL` e con i casi che passano da `marked`. Nessuna azione al merge, salvo il percorso nuovo (voce sopra).

### Helper condivisi al posto delle copie (`platform`, `url-parse`, `lang-tag`, `html-escape`, `list-format`)

Comportamenti che stavano riscritti in più file ora hanno un modulo solo in `core/engine/utils/`: `injectIsBrowser()` (43 usi di `isPlatformBrowser(inject(PLATFORM_ID))`), `tryParseUrl` (i `try { new URL() }`), `normalizeLangTag` (4 copie: le due `app.config`, lo script di build e `TranslateService`), `toOpenGraphLocale`/`languageRegion` (2 copie e una a metà), `escapeHtml`/`escapeXml` (6 copie), `joinList` (`Intl.ListFormat`) e `prefersReducedMotion()`. Nelle pagine legali, il tipo del segmento di rotta è `LocalizedPath` (era scritto due volte) e i campi di uno slot sono dichiarati una volta. Un solo effetto visibile: `escapeHtml` ora esce sempre anche gli apici, quindi un titolo o un nome app con `'` esce come `&#39;` in `index.html` (stesso aspetto), e la sitemap esce `'` come `&apos;`. `ImgBuilderService.escapeXml` non c'è più: era una seconda copia, la funzione è `escapeXml` di `core/engine/utils/html-escape.ts`. **Al merge**: chi chiamava `ImgBuilderService.escapeXml(x)` importa `escapeXml` da lì e lo chiama uguale. `TranslateService.normalizeBcp47`, `brandColors` e gli altri simboli pubblici restano dove erano.

### Un solo costruttore degli URL di contatto (`ContactUrl`)

I QR di WhatsApp e mail e `security.txt` costruivano gli URL a mano, con copie che divergevano da quelle dei bottoni. Ora passano tutti da `ContactUrl`. Corretto un difetto: `ContactUrl.mail` scriveva lo spazio di oggetto e corpo come `+`, che i client di posta non decodificano (arrivava «Ciao+mondo»); ora `%20`. I QR non portano più `?text=`, `subject=` e `body=` vuoti. Nessuna azione al merge.

### `app-embed`: il consenso si dichiara per embed, e qualunque iframe (breaking)

`EmbedSource` ha ora `consent`, **obbligatorio**: le chiavi di `COOKIE_MAP` che il frame scrive o legge (`CookieKey[]`), oppure `null` (nessun cookie né storage: iframe diretto, subito, senza facade). La categoria non si scrive più: si ricava da ogni voce, quindi se una voce cambia categoria la seguono tutti gli embed che la citano; con più voci il frame parte da solo quando tutte le loro categorie sono accettate. `EmbedProvider.category` resta come valore tipico e ripiego a runtime: un `consent` assente, vuoto o con una voce che `COOKIE_MAP` non ha (un contenuto da un file o dal backend) non diventa mai `null` né `Technical`, ricade sulla categoria del provider o su `Profiling`. Si aggiunge la forma `{ frame: 'https://…', title, consent }` per un indirizzo qualunque, senza provider, con `label` e `privacyUrl` facoltativi.

Corretti quattro difetti: un clic su «Carica» valeva per l'istanza (cambiando `source` il nuovo contenuto partiva da solo, anche di un'altra categoria), ora vale per quel contenuto; un `source` nuovo ma identico ricaricava il frame; a frame caricato non c'era più «Apri su…»; altezza e indirizzo non avevano un tetto (1600 px, 2048 caratteri). Un frame della stessa origine del sito si rifiuta. `sandbox` e `allow` sono input del componente (un `frame` ha di serie `allow-scripts allow-same-origin` e `allow=""`), e un provider può dichiarare `sandbox`, `allow` e `sizeMessage` (l'altezza che il frame comunica con un `postMessage`, con origine esatta, finestra del proprio iframe, limiti e freno anti-ciclo). In sviluppo la console avvisa se la categoria dichiarata non ha voci in `COOKIE_MAP` (il banner non mostrerebbe l'interruttore e il frame non partirebbe mai da solo) e se `null` contraddice un provider che di solito imposta cookie.

**Al merge**: obbligatorio per chi usa `app-embed`. Un `source` senza `consent` non compila: censisci in `COOKIE_MAP` le voci del servizio (per un provider di serie, es. il cookie o lo storage che scrive il player, con `provider` e `providerUrl`) e aggiungi `consent: ['laTuaVoce']` a ogni oggetto; una voce `Profiling` dà lo stesso comportamento di prima. `consent: null` solo dopo aver valutato che il frame non scrive né legge nulla e che il contatto col terzo (IP, intestazioni) ha la sua base giuridica e la sua informativa: le linee guida 2/2023 dell'EDPB dicono che anche questi possono ricadere nell'art. 5(3) ePrivacy. Togliere l'iframe alla revoca non cancella i cookie che il terzo ha già scritto.

### Il colore del brand passa nel design system: `colori.brand` (breaking)

`site.colorTema` esce da `global-settings.json` e diventa `colori.brand` del design system. Tutto l'aspetto sta ora in un posto solo: il brand può stare nel campionario come gli altri colori (`brand: c.bordeaux`) ed è validato con loro (hex valido, parte del campionario se dichiarato). Senza `colori.brand` il brand è `#0d6efd`, il blu di serie di Bootstrap, non più un grigio. Dentro il codice non cambia niente: `ContestoSito.config.colorTema`, `--colorTema` e `AppearanceService.colorTema()` restano, letti dal design system. `environment.ts` non porta più il colore; lo schema di `global-settings.json` non ha più `site.colorTema`.

**Al merge**: obbligatorio. Il build si ferma finché `site.colorTema` resta in `global-settings.json`, e il messaggio dice cosa scrivere. Togli la riga dal JSON e nel design system del sito (quello passato a `shell.designSystem` in `site.ts`) aggiungi `colori: { brand: '<lo stesso hex>' }`; con un campionario metti il colore fra i campioni e scrivi `brand: c.<nome>`.

### `colori.palette.primary` per tono: `{ chiaro, scuro }`

`colori.palette.primary` accetta, oltre a un hex solo (esatto e uguale nei due toni, come prima), la forma `{ chiaro: '#…', scuro: '#…' }`: un hex esatto per tono, ognuno con il suo avviso di contrasto. Serve a un brand che nei due toni vuole due colori, come un giallo chiaro: sul pannello bianco un giallo scuro, sul fondo nero il giallo pieno; con un hex solo uno dei due toni resta spento o illeggibile. La forma vale solo per `primary` (gli altri colori di palette restano un hex solo, e la validazione lo dice); con un campionario devono esserne parte entrambi.

**Al merge**: nessuno. Un `primary` scritto come stringa resta com'è.

### Primary nel tono scuro e fondi tenui: il brand resta riconoscibile su ogni fondo

Due correzioni al tema, viste sui figli reali (un brand celeste su blu notte, un giallo su blu, un bordeaux a tutta pagina).

- **Primary nel tono scuro.** Il riempimento del primary nel tono scuro partiva dal primary già scurito per il tono chiaro: un brand luminoso (un celeste `#38bdf8`, un giallo) arrivava nei bottoni spento o verde oliva, anche se sul fondo scuro si staccava benissimo da sé. Ora parte dal brand: resta com'è se si stacca dal fondo (3.2:1, con testo leggibile sopra) e viene schiarito solo quanto basta se no (un blu notte, un nero). Il tono chiaro non cambia.
- **Fondi e bordi tenui** (`--bs-<colore>-bg-subtle` e `-border-subtle`: `.bg-primary-subtle`, alert, voci di lista colorate). Bootstrap li ottiene mescolando il colore col bianco o col nero, giusto solo su una pagina bianca o nera: su un fondo blu il giallo diventava oliva, su un bordeaux l'ocra diventava marrone. Ora il colore si mescola con lo sfondo della pagina del tono, con le stesse proporzioni; su una pagina quasi bianca o quasi nera il risultato è quasi identico a prima. Il testo `-text-emphasis` resta tarato a 4.5:1 sul nuovo fondo.

**Al merge**: nessuno. Cambia l'aspetto: nel tono scuro i bottoni primary di un brand luminoso diventano il brand pieno (un `.btn-primary` ritoccato a mano negli stili di progetto per ottenerlo si può togliere), e i fondi tenui dei siti a pagina colorata prendono la tinta della pagina.

### `colori.palette.primary`: il colore delle azioni separato dal brand

Il colore d'identità (`colori.brand`: og:image, QR, superficie `'brand'` di navbar e footer, tinta delle superfici) e il colore delle azioni (bottoni, spunte, switch, barre) non sono per forza lo stesso: un brand arancione con i bottoni verdi, o uno sfondo blu notte con il primary giallo chiaro. `colori.palette.primary` ora è ammesso, come `secondary`/`info`/`success`/`warning`/`danger`, ed è un colore "duro": il fill è quell'hex, esatto e uguale nei due toni; come testo (link, outline) il primary usa una variante resa leggibile. Se il fill non si stacca dalle superfici `generate:statics` avvisa, senza correggerlo. Senza `primary` in palette il fill resta il brand corretto per tono (voce sopra).

**Al merge**: nessuno.

### Marchio della navbar: gruppo `marchio`, e alcuni campi del ruolo diventano default (breaking)

`navbar.icona` passa nel nuovo gruppo `marchio` del design system, con due campi nuovi: `marchio.icona` (default `true`), `marchio.nome` (default `true`: `false` lascia solo l'icona, il nome resta per gli screen reader e torna visibile se l'icona manca o non si carica) e `marchio.dimensioneIcona` (`'media'` di serie, `'grande'` per un logo da solo). Con icona e nome spenti il marchio sparisce, link alla home compreso.

In `ruoloPagina` alcuni campi non sono più interruttori che possono solo spegnere ma default che il ruolo cambia nei due versi: `showBrandIcon` (default `marchio.icona`), e i nuovi `marchioNome` (default `marchio.nome`), `navbarFissa` (default `navbar.fissa`) e `larghezza` (default `larghezza`; sposta insieme contenuto, navbar e footer della rotta). Navbar, footer, pannello, breadcrumb, smoke e fade restano interruttori: un ruolo li spegne e basta.

**Al merge**: un design system con `navbar: { icona: … }` non compila (`tsc`) e la validazione lo ferma con la riga da scrivere: `marchio: { icona: … }`. Il codice che legge `ContestoSito.config.aspetto.navbar.icona` passa a `aspetto.marchio.icona`. Un ruolo con `showBrandIcon: true` ora mostra l'icona anche se il design system la spegne (prima non aveva effetto).

### Riepilogo degli errori: punteggiatura dei messaggi e pallino sulla prima riga

`app-error-summary` toglieva asterischi e due punti anche dal messaggio del campo, non solo dal nome: «Inserisci il numero: da 13 a 19 cifre» diventava «Inserisci il numero da 13 a 19 cifre». Ora la pulizia vale solo per il nome («Numero *:» → «Numero»), il messaggio resta com'è scritto. Una voce che va a capo ha il pallino sulla prima riga, non sull'ultima.

**Al merge**: nessuno.

### Footer: l'input di allineamento di `app-footer-link-row` si chiama `justify`

`app-footer-link-row` aveva un input `align`, e scritto come attributo (`align="end"`) finiva nel DOM come attributo HTML `align`, che Pa11y segnala (H49) su ogni pagina. L'input si chiama `justify` (`center` di serie, `end`), come il `justify-content` di Bootstrap che comanda. I due usi sono nell'Engine (`footer.component.html`, `footer-nav.component.html`).

**Al merge**: nessuno per i figli che popolano i link del footer da `nav.ts`. Chi usa `<app-footer-link-row align="…">` in un proprio template passa a `justify`.

### `/cdn-cgi/preview`: una riga di log per ogni immagine non trovata

Quando la sorgente di un'anteprima (`id` o `blobGuid`) non si trova, la route risponde 404 e scrive una riga di log, `[og-preview] immagine non trovata (id "…")` o `(blobGuid "…")`, una volta per sorgente.

**Al merge**: nessuno.

### L'`info` di un `contentLoader`: un campo senza valore non cancella quello della pagina

L'`info` che un `contentLoader` restituisce si fonde sopra quella statica della pagina, e ora un campo assente, `undefined` o `null` (per `ogType` anche vuoto) vale «nessun valore»: resta quello della pagina, e `'website'` si usa solo se né il loader né la pagina dichiarano un `ogType`. Per dire «no» ci sono `ogImage: false` e `noindex: false`. È la stessa regola già scritta per `updatedOn` («assente, `null` o non valida = resta la data di build»), estesa a tutti i campi. Un loader che per un contenuto senza immagine propria restituisce `ogImage: undefined` tiene così l'immagine di ripiego della pagina, e un `noindex` dichiarato sulla pagina non cade per un campo mancante.

L'`info` può venire da un JSON del backend, dove `"false"` è una stringa truthy e nessun campo ha un tipo garantito: `sanitizeContentLoaderInfo` ammette solo i campi noti col loro tipo (`title`, `path`, `description` e `ogType` stringhe, `noindex` e `isExternal` booleani, `structuredData` oggetto, `ogImage` `false` o un oggetto con `id`/`blobGuid` stringhe e `soloSfondo` booleano, più `updatedOn`). Un campo col tipo sbagliato o sconosciuto è ignorato: vale la pagina, e il log lo segnala una volta per pagina e campo (nel server alla prima visita, nella console del browser nelle navigazioni successive). Un `noindex: "false"` non toglie una pagina dall'indice. La fusione sta in `mergeLoaderInfo` (`siteBuilder.ts`), chiamata da `content.resolver.ts`.

**Al merge**: nessuno per un loader che restituisce valori veri. Cambia solo per chi restituiva `undefined`, `null` o un `ogType` vuoto per sovrascrivere un valore della pagina: ora vale quello della pagina.

### `configSEO` in `site.ts`: i default SEO di sito in un posto solo (breaking)

Le impostazioni SEO di sito stavano sparse al primo livello di `buildSite`; ora stanno in `configSEO`: `jsonld`, `formatBrowserTitle`, `resolveBlobImageUrl` e `dynamicSitemapCache`, più il nuovo `ogImage.soloSfondo` (default `false`: titolo e favicon sull'og:image; `true`: immagine intatta). Anche `SiteConfig` le espone sotto `configSEO`. Un valore col tipo sbagliato (un booleano che non lo è, una funzione che non lo è) ferma il build.

`og.soloSfondo` esce dal design system e si scrive in `configSEO.ogImage.soloSfondo`. Una pagina fa eccezione con `otherSEO.ogImage: { id: 'img4k', soloSfondo: true }`, o con l'`ogImage` del `PageInfo` di un `contentLoader`, in entrambe le direzioni; serve un'immagine (`id` o `blobGuid`) e conta solo un booleano. Il valore entra nel payload cifrato, quindi URL e cache dell'og:image sono per pagina. L'`ogImage` di un `contentLoader` si fonde con quello statico (`mergeOgImage` in `siteBuilder.ts`): un `id`/`blobGuid` non vuoto del loader vince; vuoto, `undefined` o assente non cancella l'immagine della pagina (né la card generata, se la pagina non ne ha); `soloSfondo` è quello del loader se lo dichiara, altrimenti quello della pagina; `ogImage: false` del loader toglie l'og:image. La demo mostra entrambi i livelli: `configSEO` in `site.ts` e `soloSfondo: true` sulla pagina «Che faccio». Dettagli in `frontend/README.md` («`OgImageRef`», «og:image generata», «JSON-LD Strutturato»), ricetta in `AGENTS.md`, interni in `ENGINE.md`.

**Al merge**: un figlio che non ha configurato niente di tutto questo non deve fare nulla: i default risolti sono gli stessi di prima. Chi ha usato i campi spostati: i quattro campi al primo livello di `buildSite` e `og.soloSfondo` nel design system li segnala `tsc` (`og.soloSfondo` anche la validazione, come campo sconosciuto). Anche `configSEO`, `configSEO.ogImage` o `configSEO.jsonld` scritti come non oggetto fermano il build. In `site.ts`: `buildSite({ jsonld, formatBrowserTitle, resolveBlobImageUrl, dynamicSitemapCache })` diventa `buildSite({ configSEO: { jsonld, formatBrowserTitle, resolveBlobImageUrl, dynamicSitemapCache } })`, e `og: { soloSfondo }` del design system diventa `configSEO: { ogImage: { soloSfondo } }`. `og.testo` resta nel design system. Il codice del figlio che legge `ContestoSito.config.jsonld`, `.formatBrowserTitle`, `.resolveBlobImageUrl` o `.dynamicSitemapCache` passa a `ContestoSito.config.configSEO.<campo>`, e `ContestoSito.config.aspetto.og.soloSfondo` a `ContestoSito.config.configSEO.ogImage.soloSfondo` (`tsc` li segnala). La demo (`site.ts`, pagina «Che faccio» in `pages/app.pages.ts`) mostra `configSEO` e `soloSfondo`: sono file di Dominio, e se il figlio ha toccato quelle stesse righe il merge va in conflitto e vince il figlio (`git checkout --ours <file>`).

### Deploy con ApiKey ruotata: i servizi pubblicati si ricreano sempre

Se la chiave cambiava e un servizio aveva l'immagine invariata (deploy parziale), `docker compose up` non lo ricreava: frontend e backend tengono l'ApiKey in cache dall'avvio, e il lato non ricreato rispondeva 401 su ogni `/api`. `deploy.sh` e `deploy-release.sh` ora passano `--force-recreate` a `up` quando `KEY_CHANGED` è vero; gli altri deploy restano com'erano. Il blocco «Coerenza frontend↔backend» continua a riallineare il lato non pubblicato.

**Al merge**: nessuno (scripts/ è Engine/scaffold: vince il template).

### `generate:statics` toglie i vecchi `sitemap.xml`, `llms.txt` e `security.txt` da `public/`

Da quando sono rotte del server SSR non si generano più, ma una copia rimasta in `frontend/public/` dalle versioni precedenti restava lì: `ng serve` la serviva al posto della rotta vera, con dati vecchi (su Br1Gaming la sitemap elencava due generatori tolti dal backend, che rispondevano 404). Ora `generate:statics` li toglie a ogni avvio e build. `public/` è gitignored, quindi lì c'è solo roba generata: niente di scritto a mano va perso. In produzione non cambiava niente: il server monta le rotte prima dei file statici.

**Al merge**: nessuno.

### Pausa dello smoke: pulsante sticky sopra quello dei cookie

Nuovo `MotionPauseComponent` (`app-motion-pause`): ferma o riprende lo smoke (WCAG 2.2.2) con la stessa preferenza di `app-motion-toggle`. È un `sticky-bottom` di Bootstrap alto 0 fra `<main>` e footer: flotta sopra il pulsante dei cookie e si ferma da solo dove inizia il footer, senza JavaScript. Solo dove lo smoke si vede; nascosto col banner dei cookie aperto, con `prefers-reduced-motion` e in stampa. Fermo sopra il footer tiene la sua corsia, così non copre il contenuto sotto `md`. `SmokeEffectComponent` ora segue `prefers-reduced-motion` anche quando cambia a pagina aperta (prima la leggeva solo all'avvio: accesa dopo, lo smoke continuava a muoversi senza più il pulsante per fermarlo). Copyright e descrizione del footer vanno a capo anche su parole lunghissime (`text-break`). Il pulsante dei cookie resta in fondo allo schermo anche sotto `md` (via i 5rem in più), e il footer riserva in fondo solo la corsia dei pulsanti fissi (`--space-4 + --fabSize`, nuovo token usato anche da `.fab`), così a fine pagina non coprono l'ultima riga (WCAG 1.4.10, 2.4.11).

**Al merge**: nessuno. Chi aveva `app-motion-toggle` nel footer solo per la 2.2.2 può toglierlo.

### Footer: una sola barra compatta in fondo, solo Bootstrap

Il footer occupava molto più spazio del suo peso: `py-5`, due `<hr>`, `pb-3`/`pt-3` e il `margin-bottom` di Bootstrap sull'ultimo paragrafo lasciavano circa 4rem di vuoto sotto l'ultima riga. Ora, sotto i link del progetto (invariati), c'è una sola barra: copyright e descrizione a sinistra, Mappa del sito e pagine legali a destra; sotto `md` in colonna e centrate. Un solo separatore. È scritto solo con utility di Bootstrap (`d-flex`, `py-4`, `small`, `my-3`…): la regola `.footer-fineprint` è sparita da `_footer.scss` e non ce n'è una nuova. La Mappa del sito passa **prima** delle policy nella fascia (privacy, cookie e le altre restano nel loro ordine). La descrizione sta su una riga sua, a tutta larghezza, sotto la barra, così i sei link legali stanno su una riga sola da `md` in su; sotto `md` il footer ha più spazio in fondo (`pb-5` più `pb-4`) perché i pulsanti flottanti (cookie, «torna su») non coprano l'ultima riga. L'ordine della fascia legale è deciso dal builder (`resolveLegalFooterLinks`), non dal componente. La descrizione ora è davvero in corsivo (`fst-italic`: la classe `italic` non esisteva). `app-footer-link-row` guadagna l'input `align` (`center` di serie, `end` per la barra).

**Al merge**: nessuno. Un figlio con stili sul vecchio markup del footer (`.footer-fineprint`, `.row.pt-3`) li adatta.

### Footer e banner cookie: interruttori visibili e righe allineate

- **Interruttore nel footer** (`app-motion-toggle` e ogni `form-switch` sulla fascia a tinta del brand): acceso, la pista di Bootstrap è `primary`, spesso identica al footer, e restava visibile solo il pallino (WCAG 1.4.11). Ora il bordo è del colore del testo della fascia (`_bootstrap-theme.scss`).
- **Banner cookie**: le righe delle categorie finivano 48px prima dei bottoni, perché lo spazio per la X (`pe-5`) era sull'intero contenuto; ora è solo sul testo. Switch e badge «Necessari» finiscono sullo stesso bordo destro, e la freccia di apertura sta accanto al nome della categoria invece che a destra a x diverse per riga.
- Corretto un commento in `_footer.scss`: con un solo gruppo la colonna sta a sinistra, non centrata.

**Al merge**: nessuno.

### Test avversari su tutto: correzioni

Una passata di prove cattive (22 casi nel browser per `notify.modal`, 23 token costruiti a mano, 40 ritorni al login malevoli, strutture strane per la mappa, stati dei bottoni su touch, e il nuovo `a11y-check.sh` sulle pagine vere dei quattro figli) ha trovato e fatto correggere:

- **`notify.modal`**: chiudere e riaprire subito la stessa modale con la stessa `key` perdeva la seconda apertura (ora la `key` si libera all'inizio della chiusura); un titolo di soli spazi disegnava un'intestazione vuota e un dialogo senza nome (ora vale nessun titolo).
- **Rinnovo di sessione**: un `sessionStart` vicino all'anno 9999 faceva traboccare il calcolo della scadenza e dava un 500 (ora l'inizio sessione non può essere nel futuro).
- **Ritorno al login**: la pagina di login in un'altra lingua (`/login` da `/en/login`) non veniva riconosciuta e dopo l'accesso si tornava al form; il ripiego per una lingua che il sito non ha ora è `/`.
- **SiteBuilder**: il conflitto con l'indirizzo della Mappa del sito dell'Engine ora dice come uscirne (`legal.siteMap: false`).
- **`a11y-check.sh`**: una pagina 4xx/5xx passava «a posto» con zero elementi; ora è un errore.
- **Focus**: un campo che si toglie bordo o ombra con `border-0` / `shadow-none` perdeva ogni indicatore di focus (visto sui due editor di Br1Gaming): ora tiene l'anello del sito.

Provati e **senza difetti**: azioni di modale che lanciano o rifiutano, tre clic veloci su un'azione lenta, `canClose` che lancia, `owner` già distrutto, HTML nei titoli (resta testo), raffica di 15 aperture/chiusure, conferma SweetAlert sopra la modale, firme e algoritmi dei token (`none`, HS512, chiave sbagliata), login spento (la rotta non esiste), stati attivo/aperto/scelto/disabilitato dei bottoni su touch, mappa a tre livelli con sezioni omonime, riservate, parametriche e disabilitate.

**Al merge**: nessuno.

### `foldText`/`TextFold`: legature, larghezza piena e lettere senza accento scomponibile

Provata la parità fra frontend e backend su 28 testi (0 differenze): erano uguali, ma buttavano le lettere che la scomposizione Unicode non riduce. «Straße» diventava `stra-e`, «Øresund Łódź» `resund-odz`, «ﬁne» `ne`, il testo a larghezza piena spariva. Ora entrambi usano la scomposizione di compatibilità (NFKD: legature, larghezza piena, `Ⅻ` → `xii`) e una tabella per `ß`, `æ`, `œ`, `ø`, `ł`, `đ`, `þ`, `ð`, `ı`, `ħ`: `strasse`, `oresund-lodz`, `fine`, `aesir-oeuvre`. Greco, cirillico e ideogrammi restano fuori dagli slug (si usa il `fallback`).

**Al merge**: uno slug salvato da un nome con quelle lettere cambia al prossimo calcolo; con indirizzi «nome + codice» (la ricetta dei siti con molti dati) porta comunque alla scheda giusta. Una ricerca per «strasse» ora trova «Straße».

### Revoca al millisecondo e toast «Resta connesso» che non sparisce su errore

- **Revoca della sessione**: `AuthService` scrive anche `loginTimeMs` e la revoca confronta i millisecondi (`SessionRevocation.LoginTimeMs`). Prima un login nello stesso secondo di «esci da tutti i dispositivi» (o di un cambio password) dava un token respinto per tutta la sua durata. Un token con il solo `loginTime` vale come emesso all'inizio del secondo, così una revoca nello stesso secondo lo respinge.
- **Toast con `action.keepOpen`**: l'azione ora gira prima che il toast si chiuda (`preConfirm`). Prima SweetAlert lo chiudeva al clic, e un rinnovo di sessione fallito non mostrava né l'errore né il «riprova».
- **«Accedi» della navbar col ritorno**: il link di login è la direttiva `appLoginLink` su un `<a>` (classi e testo restano di chi la usa) e `user-nav` la usa al posto di `app-nav-link`: da qualunque pagina, dopo l'accesso si torna lì, parametri compresi, invece che alla home. Sul login mette `aria-current="page"`. `loginUrlWithReturn` diventa `loginUrlFrom(lang, here)`, che non annida il login dentro sé stesso.
- **`returnUrl` in base64url**: il ritorno viaggia come un solo blocco `[A-Za-z0-9_-]` (`encodeReturnUrl`/`decodeReturnUrl`, `returnUrlParam`), senza `%` annidati anche con filtri lunghi e accentati; il limite sale da 2000 a 4000 caratteri decodificati. Un `?returnUrl=/percorso` in chiaro non vale più: si ripiega su `returnPageType` o sulla home.
- **`app-embed`**: «Carica» porta il focus sul proprio player, non sul primo dello stesso provider nella pagina.
- **`PasswordHasher`**: nuovi hash a 600 000 iterazioni (vedi sotto). `Verify` costa sempre almeno le iterazioni correnti: con `null` (account inesistente), un hash malformato o uno vecchio a 210 000 calcola il resto a vuoto, così il tempo di risposta non dice quali utenti esistono (misurato: circa 59 ms in tutti e cinque i casi).
- **`app-motion-toggle`**: un `id` diverso per ogni copia (footer e impostazioni insieme non duplicano più `motion-toggle`).
- **`LeaveGuardService.confirmDiscard(only)`**: una richiesta per le sole voci di una modale non riceve più la risposta del dialogo di uscita dalla pagina già aperto.

**Al merge**: chi verificava gli account inesistenti contro un proprio `HashFinto` passa `null` (`Verify(pwd, account?.PasswordHash)`) e toglie la costante. `components/shared/user-nav/` è Dominio: un figlio che l'ha toccato riporta a mano lo scambio `app-nav-link` → `<a appLoginLink>` (quattro righe del template). Una `ISessionRevocation` propria che confronta `SessionRevocation.LoginTime` (secondi) funziona come prima; per la precisione al millisecondo passa a `LoginTimeMs` e salva l'istante di revoca in millisecondi.

### Controlli di accessibilità live in CI: `scripts/test/a11y-check.sh`

I difetti trovati a mano in questa tornata (focus sotto 3:1 su bottoni e navbar, X di 16 px, nome in inglese, tema scuro) li avrebbe visti solo chi provava il sito in un browser. Ora sono un controllo fisso (`a11y-check.sh BASE_URL [PATH…]`, motore `a11y-checks.mjs`, agganciato a `run-all.sh` e al workflow di CI dopo Pa11y/Lighthouse, senza dipendenze nuove: Puppeteer e axe-core sono già in `frontend/node_modules`). Su ogni pagina scoperta da `/health`, in tema **chiaro e scuro** (Pa11y guarda solo quello di serie): (1) `axe` WCAG 2.0/2.1/2.2 A e AA; (2) **indicatore di focus ≥ 3:1** su ogni elemento raggiunto con Tab (conta l'anello, l'ombra, il bordo dei campi e il bordo del riquadro che avvolge un editor); (3) per ogni `[aria-haspopup="dialog"]`: il dialogo ha un nome, la X ha nome e area ≥ 24 px (avviso sotto i 44 px dell'Engine), nessuna violazione `axe` dentro, si chiude con Escape e il focus torna al pulsante che l'ha aperto. Esce con 2 (saltato) se mancano le dipendenze. Provato sulla demo (22 pagine × 2 temi) e su ArchivioCase (tre dialoghi di ricerca); durante la prova ha segnalato un falso positivo sull'editor Markdown in tema scuro, corretto nel controllo.

**Al merge**: nessuno.

### Modali con intestazione, corpo e piè propri: il corpo scorre e il piè non si taglia

Un componente mostrato con `notify.modal` che porta il suo `.modal-header/.modal-body/.modal-footer` (come `PasswordDialog` di ArchivioCase) restava dentro la scatola a blocco del suo elemento host: nel pannello flex il corpo non si restringeva e, su uno schermo basso (un telefono in orizzontale, 360 px), il piè con il pulsante finiva tagliato e irraggiungibile. Ora, nelle modali `modal-dialog-scrollable`, l'host del componente non fa da scatola (`display: contents`, in `_base.scss`): intestazione, corpo e piè tornano figli diretti del pannello. Un `form` che li avvolge è escluso, perché togliergli la scatola ne cambia il ruolo per alcune tecnologie assistive. La X di chiusura, inoltre, non si restringe più (`flex-shrink: 0`): in un'intestazione flex con un titolo lungo, a 320 px scendeva a 43 px. Provato su Pixel 7, iPhone SE (320×568) e telefono in orizzontale (740×360) con le modali di ArchivioCase, a mano e con dati di prova.

**Al merge**: nessuno. Per vedere il corpo scorrere, la modale deve avere `modal-dialog-scrollable` (di serie solo quando il servizio disegna intestazione o pulsanti): una finestra con contenuto proprio lo aggiunge in `dialogClass`.

### Controlli di qualità, avvisi del compilatore e del lint

- **Avviso CS0108 nei figli: `EngineApiController.Sitemap` rinominata `SitemapNotifier`.** `Sitemap` è il nome naturale di un'azione che espone un catalogo `dynamicParams` (`GET strutture/sitemap`, la ricetta stessa dell'Engine): la proprietà dell'Engine la nascondeva e il compilatore avvisava in ogni figlio che la scriveva. Alternative considerate: `new` sull'azione del figlio (toglie l'avviso solo lì, e ogni figlio nuovo lo ritroverebbe), `NoWarn` (nasconde anche gli avvisi veri). Il nome ora è quello del suo tipo, che nessuna azione prenderebbe. **Breaking, un solo punto:** chi chiamava `Sitemap.NotifyChangedAsync(ct)` scrive `SitemapNotifier.NotifyChangedAsync(ct)`.
- **Lint:** il file generato `global-settings.types.ts` è escluso da ESLint (la sua direttiva `eslint-disable` risultava «inutilizzata»).
- **Stringhe di SweetAlert nella lingua del sito.** I dialoghi senza testi propri ricadevano sull'inglese di SweetAlert («OK», «Cancel», «No», «Close this dialog»). Ora i valori di serie del mixin sono `confermaAzione`, `noAzione`, `annullaAzione` e `chiudiAzione` nella lingua corrente, e i dialoghi di successo/errore hanno il loro «Chiudi». Verificato in inglese: il toast dell'avviso di sessione dice «Stay signed in» e la sua X «Close».
- **Dopo il login si resta nella lingua.** `loginReturnTarget` ricadeva su `/` (la home della lingua di default): un login fatto da `/en/login` senza `returnUrl` riportava all'italiano. Ora il ripiego è la home della lingua corrente (`/en`). Chi passa un `fallback` esplicito non cambia.

### `notify.modal({ title, actions, key, owner })`: intestazione, X, pulsanti, una sola istanza e chiusura col proprietario

Prima ogni contenuto di modale scriveva il proprio `.modal-header` con la propria X (in ArchivioCase tre variazioni diverse): ognuna da tenere uguale alle altre. Ora `notify.modal(..., { title: 'Dove' })` disegna da sé l'intestazione standard, con il titolo (che dà il nome al dialogo, `aria-labelledby`) e la X (`.btn-close`, 44 px, «Chiudi», rispetta `canClose`). `closeButton: false` toglie la X (una modale che si chiude solo con un'azione sua); `closeButton: true` senza `title` disegna la sola X; con `bare` non si disegna niente. Senza `title` né `closeButton` la modale è identica a prima: l'intestazione, se c'è, resta del contenuto.

Anche il piè: **`actions`** descrive i pulsanti come le voci di un menu contestuale: `{ label (chiave i18n o testo), icon?, action?, closes?, variant?, disabled? }`. `action` gira al clic (anche asincrona: i pulsanti restano disabilitati con `aria-busy` finché non finisce; se risolve `false` o lancia, la modale resta aperta); `closes: true` chiude dopo l'azione, rispettando `canClose`; `variant` è `primary` | `secondary` (default) | `danger` | `link`; `disabled` è una funzione che, se legge dei signal, il pulsante segue da sé (un `effect` che muore con la modale). Il contenuto resta il solo corpo (`.modal-body`).

**Scorrimento.** Con intestazione o piè disegnati dal servizio, la modale è `modal-dialog-scrollable` di serie: se il contenuto è più alto dello schermo scorre solo il corpo, mentre il titolo con la X e i pulsanti restano fermi (prima, senza `modal-dialog-scrollable` nel `dialogClass`, scorreva l'intera modale e il piè usciva dallo schermo: provato su «Come dormite» di ArchivioCase a 420 px di altezza). Un contenuto senza un suo `.modal-body` viene avvolto dal servizio, e l'elemento host di un componente non fa da scatola (`display: contents`), così il corpo non viene tagliato. `scrollable: false` lascia scorrere l'intera modale. Le modali che non usano `title`, `closeButton` o `actions` non cambiano.

Il corpo scorrevole ha **ombre sfumate in alto e in basso, solo dove c'è altro da scorrere** (spariscono a fine corsa; CSS puro, nessun testo né JS): il segnale standard che il contenuto continua. **`titleIcon`** mette un glifo Font Awesome davanti al titolo.

Tre opzioni in più, tutte facoltative:
- **`key`**: una sola modale per chiave; una seconda chiamata mentre la prima è aperta restituisce la stessa maniglia invece di aprirne un'altra (un doppio clic non ne apre due; contenuto e opzioni della seconda si ignorano).
- **`owner`** (di solito `inject(DestroyRef)`): quando il componente che l'ha aperta viene distrutto (un `@if`, un cambio di scheda: non solo un cambio pagina) la modale si chiude da sé, senza `canClose`.
- **`afterClosed` ora dice come si è chiusa**: `'action'` (un pulsante con `closes`), `'closed'` (`ref.close()` dal codice), `'dismiss'` (X, Escape, clic fuori), `'navigation'` (cambio pagina), `'owner'`. Chi usava `afterClosed.then(() => …)` non cambia.

Più modali insieme funzionano (provato nel browser): una conferma sopra una modale (SweetAlert dentro la modale in cima) e due `notify.modal` impilate; Escape chiude solo quella in cima, la sotto resta, il cambio pagina le chiude tutte e ripulisce lo sfondo e `modal-open`.

```typescript
this.notify.modal(this.contenuto(), {
    title: 'Dove', returnFocusTo: bottone, key: 'dove', owner: this.destroyRef,
    actions: [
        { label: 'togliZona', icon: 'fa-solid fa-rotate-left', action: () => this.togliZona(), disabled: () => this.nessunaZona() },
        { label: 'applica', variant: 'primary', closes: true, action: () => this.applica() },
    ],
});
```

**Al merge**: nessuno. Per uniformare una modale: togliere il `.modal-header` dal suo template e passare `title`.

### Le X di chiusura: area di tocco e nome

Provate nelle modali e nei toast (lightbox, toast con chiusura, modali Bootstrap di ArchivioCase): chiudono tutte con clic, tocco ed Escape, e il focus torna al bottone che le ha aperte. Due difetti dell'Engine corretti:

- **`.btn-close` di Bootstrap misurava 16×16 px**, sotto i 24 px di WCAG 2.5.8 e ai 44 px che l'Engine dà ad ogni controllo. Ora l'area cliccabile è `--touchTarget` (44 px), con l'icona sempre da 1 em, centrata.
- **La X dei toast e dei dialoghi SweetAlert** si chiamava «Close this dialog» (inglese, di serie) e misurava 26×26 px: ora il nome è `chiudiAzione` («Chiudi», nella lingua del sito) e l'area è da 44 px.

**Al merge**: nessuno. Le X proprie di un progetto (un `btn-outline-secondary btn-touch` con l'icona, come in ArchivioCase) funzionano e non cambiano; passare a `.btn-close` è facoltativo.

### Pulsante del menu mobile: solo le tre barre

Il pulsante del menu sotto `md` mostrava le tre barre, l'etichetta «Menu» e un bordo. Ora di serie sono **solo le tre barre**, senza bordo (area di tocco comunque da 44 px, nome accessibile invariato). Chi vuole l'etichetta o il bordo li accende nel design system: **`navbar.etichettaMenu`** e **`navbar.bordoMenu`** (booleani, default `false`; validati come gli altri campi). A desktop il pulsante resta nascosto come prima. Il focus da tastiera usa lo stesso anello del tema degli altri controlli della navbar (`--focusRing*`, ≥ 3:1: misurato circa 14:1 in chiaro) al posto del riquadro da 4px di Bootstrap, e il pulsante ha un po' d'aria dal selettore lingua.

**Al merge**: un progetto che vuole l'aspetto di prima mette `navbar: { etichettaMenu: true, bordoMenu: true }` nel suo design system.

### Sessione prolungabile, pausa dell'animazione, mappa del sito, touch senza hover appiccicato

Dall'audit WCAG nel browser: tre funzioni mancanti e un difetto su touch. Tutto verificato con uno stack vero (backend, Node SSR, Chromium).

- **«Resta connesso» (WCAG 2.2.1).** L'avviso di scadenza, due minuti prima, ora ha un pulsante che rinnova la sessione: nuovo endpoint dell'Engine `POST /session/refresh` (`EngineSessionController`, dietro login, assente col login spento) che rilascia un token con gli stessi claim di dominio (payload di sessione e ruoli) e una nuova scadenza. Il rinnovo ha un tetto, **`ExpirationSeconds × 9,5`** dal login (7 ore e 55 con i 50 minuti di serie; non si configura, segue la durata del token; nuovo claim `sessionStart`): oltre, `403` (non `401`, che farebbe scartare al client una sessione ancora valida) e l'avviso dice di salvare e accedere di nuovo. Una sessione revocata o scaduta non si rinnova (il middleware la respinge prima). Il redirect alla scadenza porta anche `returnUrl`: dopo il login si torna alla pagina con i suoi parametri. Testi `sessioneProlunga*` in `basic.*.json`.
- **Pausa dell'effetto di sfondo (WCAG 2.2.2).** `AppearanceService` espone `smokeAvailable`, `smokePaused()` e `setSmokePaused()`; `SmokeEffectComponent` li ascolta (in pausa ferma il loop e svuota il canvas: anche meno CPU). Il controllo pronto è `<app-motion-toggle />`, che **non compare se il design system non accende lo smoke**: nessuna pagina di impostazioni da tenere per un effetto che non c'è. La scelta si ricorda sul dispositivo (`smokePaused` in `ENGINE_COOKIE_MAP`, categoria `Technical`: preferenza chiesta dall'utente, esente da consenso; elencata nella Cookie Policy solo con lo smoke acceso). La demo lo monta nel footer con `addCustom`. Lo smoke che il design system accende ma **nessuna pagina mostra** (tutti i ruoli senza pannello, a tutto schermo o con `showSmoke: false`) conta come spento: `smokeAvailable` è `false`, il controllo di pausa non compare e la voce `smokePaused` non entra nella Cookie Policy (scoperto su Br1Gaming, dove lo smoke è acceso ma nessuna pagina lo vede).
- **Mappa del sito (WCAG 2.4.5), accesa di serie.** L'Engine aggiunge da sé la pagina «Mappa del sito» (`/mappa-del-sito`, `/en/site-map`…, un segmento per lingua) e il suo link nella **fascia delle policy del footer**, senza dichiarare niente in `site.ts`: l'elenco in HTML delle pagine pubbliche nella lingua corrente, derivato da `getSiteMapPages()`: le pagine pubbliche senza segmenti `:param`, **anche quelle fuori indice** (a differenza della `sitemap.xml`: in ArchivioCase la home e la ricerca sono `noindex`, e una mappa derivata dalla `sitemap.xml` sarebbe uscita vuota), tranne le riservate, il login e le pagine con **`inSiteMap: false`** (nuovo campo di pagina, per un «grazie» dopo un modulo e simili). Una pagina nuova compare da sola. La pagina della mappa è fuori indice come le policy. `legal: { siteMap: false }` la spegne, rotta e link compresi (404). Il componente `<app-site-map />` resta usabile da solo. Una ricerca nel sito non è dell'Engine: dipende dai contenuti del progetto (scelta: ci si ferma alla mappa).
  - **Per sezioni.** La mappa mostra la struttura che il sito dichiara: i contenitori dell'albero delle pagine (es. «Policy» con le sue cinque pagine legali) diventano sezioni con un titolo, rientro con un filo a sinistra e due colonne da `md`. Una sezione con una sola pagina non fa gruppo. Solo classi Bootstrap, nessun CSS proprio; i titoli di sezione sono intestazioni (`aria-level` cresce con la profondità). `getSiteMapPages()` porta per ogni pagina la sua `trail` (i titoli dei contenitori).
- **Touch: lo `:hover` non resta appiccicato.** Sugli schermi senza puntatore (`hover: none`) il browser tiene `:hover` sull'ultimo punto toccato, e il bottone appena premuto (o quello che finisce sotto il dito dopo un cambio di layout) restava colorato come premuto. Nuovo `styles/engine/base/_touch.scss`: `.btn`, `.dropdown-item`, `.list-group-item-action` e `.page-link` tornano ai colori di riposo in `hover: none`, lasciando intatti premuto, attivo, aperto, scelto (`btn-check`) e disabilitato; le voci dei menu della navbar mettono lo stato al passaggio in `@media (hover: hover)`. Su desktop non cambia niente (verificato: l'hover dei bottoni resta).

**Al merge**: nessuno, salvo che la mappa del sito compare da sola: chi la vuole spenta o ne ha già una propria mette `siteMap: false` in `legal`.

### Accessibilità: correzioni emerse dall'audit WCAG nel browser

Verificate su demo e matrice dei temi con Chromium e `axe-core`:

- **2.5.3 Etichetta nel nome.** Il pulsante del menu della navbar ora ha come nome accessibile «Menu: Apri/chiudi navigazione», che contiene il testo visibile.
- **1.4.11 Contrasto dell'indicatore di focus.** Bottoni, `btn-check`, chiusure, paginazione, accordion, voci di lista, checkbox, voci e brand della navbar e il footer a sfondo tema mostrano l'anello di focus del tema (≥ 3:1), dove prima lo copriva lo stile di Bootstrap o aveva lo stesso colore dello sfondo. Sulla demo, 183 elementi su 185 col focus hanno l'indicatore ≥ 3:1; i due rimanenti (textarea dell'editor Markdown, slider) lo mostrano con un box-shadow sul contenitore.

**Al merge**: nessuno.

### Correzioni emerse dalla prova nel browser e con le API vere

Provato con uno stack vero (backend, Node SSR, Chromium, `axe-core`) prima di adottare le novità nei figli. Quattro difetti che i test in jsdom non vedevano, tutti corretti:

- **`app-field-error` produceva id duplicati.** `<app-field-error id="x">` lasciava l'attributo `id` sull'elemento ospite **e** lo metteva sul `<div>` del messaggio: `aria-describedby` risolveva l'ospite, non il messaggio (regola `duplicate-id`). L'ospite ora non tiene l'attributo. Chi lo aveva già adottato non cambia niente nei template.
- **I token con un orologio finto nel passato nascevano «non ancora validi».** `AuthService` ora scrive anche `nbf` e `iat` dal `TimeProvider` (il gestore JWT li riempiva con l'orologio di sistema): con un orologio fisso del 2020 su una macchina del 2026 il token era rifiutato. In produzione, con l'orologio di sistema, non cambia niente.
- **Il dialogo delle modifiche non salvate spariva con un doppio clic.** Il secondo clic cadeva sul fondo del dialogo, già aperto, e SweetAlert lo leggeva come «fuori» (= Annulla). Il dialogo ora ignora i clic sullo sfondo (`allowOutsideClick: false`): si esce con «Annulla» o Escape.
- **Il contrasto delle voci del riepilogo errori era sotto la soglia** (bottoni in stile link sullo sfondo dell'avviso): ora ereditano il colore del testo dell'avviso, quindi seguono il tema.

Misurato, e ora documentato: `app-embed` **richiede `frame-src`** (`frontend/README.md` «Estendere la CSP»); il precaricamento per intento anticipa l'88% dei byte della pagina più pesante della demo (non i blocchi che la pagina carica da sé).

**Al merge**: nessuno.

### Documentazione: «Un sito con molti dati» e la mappa aggiornata

Solo testo, nessun codice. Dal metodo con cui è stato costruito il figlio più ricco di dati, la ricetta in `AGENTS.md` (**«Un sito con molti dati (database, ricerca, test)»**): `IDbContextFactory` nei singleton, la fotografia immutabile in memoria con i numeri misurati (910 righe → 3,6 MB e circa 6 ms a ricerca; oltre circa 10.000 righe conviene spingere il filtro in SQL, estrapolazione dichiarata come tale), la lista bianca dei filtri, lo storico che non si sovrascrive con lo stato derivato ricalcolabile (test di idempotenza e servizio in background), URL «nome + codice breve», `TextFold` al posto di un `LIKE` rifatto a mano, il backup di un `.db` acceso con l'API di SQLite. E il metodo di test, che resta del progetto: seme anonimo nel repo («mai un dato vero»), orologio fisso, test differenziale, test avversari, confronto profondo del JSON. `README.md`: nuove righe nella mappa delle aree («Siti grandi», «Form e contenuti incorporati») e le righe di sicurezza, persistenza, cache e test aggiornate.

**Al merge**: nessuno.

### Contenuti di terze parti con consenso: `app-embed`

Emerso da un figlio con un componente per i player incorporati (YouTube, Spreaker): il commento prometteva «carica l'iframe al clic», ma il clic apriva un'altra scheda e l'iframe compariva solo con `autoload`; e la sanificazione dell'indirizzo era saltata su una stringa qualunque. Additivo.

- **`app-embed`** (`[source]`, `[providers]`): un contenuto di terzi **senza nessuna richiesta a terzi finché chi legge non lo vuole**. Si descrive con **un oggetto** (`EmbedSource`): `{ url, title }` (il provider si riconosce dall'indirizzo) oppure `{ provider, id, title }`, più `subtitle`, `cover`, `height`, `link`. Può arrivare tale e quale dal backend o da un file: una pagina disegna l'elenco con un `@for`.
- **Prima: la facade** (nome, avviso su con chi si condividono i dati, «Carica il player», privacy del provider, «Apri su…»). **Il clic carica il player di quel contenuto** e porta il focus sul player; **con la categoria accettata nel banner** (di serie `Profiling`) si carica da solo, ma solo dopo l'idratazione (il server disegna sempre la facade: niente errore di hydration). Un consenso revocato riporta alla facade i player non cliccati.
- **Provider di serie**: `youtube` (con `youtube-nocookie.com`), `vimeo` (con `dnt=1`), `spotify`, `spreaker`; uno proprio con `defineEmbedProvider`. Chiavi `embedCarica`, `embedAvviso`, `embedPrivacy`, `embedApriSu`.
- **Sicurezza**: l'indirizzo dell'iframe nasce solo da un id validato dal provider, `https:` senza credenziali né porta, host fra quelli del provider; altrimenti non si disegna niente (`resolveEmbed` non lancia mai). `sandbox`, `referrerpolicy="strict-origin-when-cross-origin"`, `loading="lazy"`. In sviluppo un host bloccato dalla CSP dice quale riga aggiungere a `frame-src`.
- **`CookieConsentService.isCategoryAccepted(categoria)`** ora è pubblico (reattivo: legge i signal).

**Al merge**: nessuno. **Da fare in un figlio che usa `app-embed`**: l'host del player in `frame-src` (`security-headers.override.json`; per YouTube `https://www.youtube-nocookie.com`, al posto di `www.youtube.com`) e una voce in `COOKIE_MAP` per provider (resta com'è se c'era già). Un figlio con un proprio componente di embed lo sostituisce: `[embedSrc]`, `[externalUrl]`, `[autoload]`… diventano un `[source]`.

### Le pagine si scaricano prima del clic (`prefetchOnIntent`)

Il template carica ogni pagina a richiesta (`loadComponent`): al clic parte il download del suo codice. Opt-in, spento di serie: nessun figlio cambia comportamento al merge.

- **`prefetchOnIntent: true`** in `site.ts`: il puntatore fermo su un link per 100 ms, il focus da tastiera o l'inizio di un tocco scaricano il codice della pagina di destinazione; il clic la apre subito. **Un ascolto delegato su tutti i link interni** (navbar, footer, breadcrumb, contenuti, Markdown): niente da aggiungere ai template. Una pagina una volta sola, al massimo due scaricamenti insieme; niente a scheda nascosta, con `saveData` o su 2G; link esterni, `target` diversi da `_self`, `download` e `mailto:` esclusi. Non è `PreloadAllModules`: non scarica tutto all'avvio.
- **Il guadagno cresce con il peso delle pagine.** Nella demo le pagine pesano da meno di 1 kB a circa 43 kB trasferiti: per quelle piccole non si vede. Pensato per siti con pagine pesanti o chi naviga da rete lenta; si misura con la build di produzione.
- Nuovi: `core/engine/services/page-prefetch.ts` (parte pura), `core/engine/services/page-prefetch.service.ts`, attivato in `app.config.ts`.

**Al merge**: nessuno. Per usarlo: `prefetchOnIntent: true` in `buildSite({...})`.

### Validatori pronti e riepilogo degli errori del form (`form-validators.ts`, `app-error-summary`)

Emerso da due figli: uno aveva un file di validatori (intero, decimale, coordinate, email, telefono) e tre varianti dello stesso riepilogo errori con focus sul primo campo; l'altro confrontava a mano la conferma della password. Additivo.

- **`core/engine/components/field-error/form-validators.ts`**: `requiredTrimmed`, `integer`, `decimal`, `coordinate`/`latitude`/`longitude`, `emailPlausible`, `phone` e `sameAs`, con i codici che `app-field-error` spiega da sé (nuovi: `integer`, `decimal`, `phone`, `sameAs`, `latitude`, `longitude`, `coordinate`; chiavi `fieldError*` in `basic.*.json`). **Un campo vuoto è valido per tutti tranne `requiredTrimmed`**: un facoltativo è `[integer()]`, un obbligatorio `[requiredTrimmed, integer()]`. `min`/`max` rendono la forma di `Validators.min`/`max`. `integer` è non negativo e arriva a 9 cifre (il limite di `parseLooseInteger`); per negativi e decimali `decimal`.
- **`sameAs('altroCampo')`** si ricalcola da sé quando cambia **l'altro** campo: senza, una conferma uguale restava «valida» dopo la modifica della password (un validatore gira solo quando cambia il suo campo). Una iscrizione per controllo, senza emettere eventi: due `sameAs` reciproci non si richiamano all'infinito.
- **`app-error-summary`** (`[items]`, `[general]`, `[heading]`) con `collectFieldErrors`, `showFormErrors` e `focusFirstInvalid` (`core/engine/components/error-summary/form-errors.ts`): in cima al form, titolo, una voce per campo con nome e messaggio, un clic porta il focus sul campo. **Letto dal DOM** (`aria-invalid` e `aria-describedby` che `appFieldError` già mette), quindi il messaggio è per costruzione quello sotto il campo e funziona con campi in componenti figli, modali e stepper. **Il focus va al riepilogo** a ogni nuovo elenco (non al primo campo), il titolo della pagina prende «Errore: » finché il riepilogo è visibile. Chiavi `errorSummaryTitolo`, `errorSummaryTitlePrefix`.
- **`app-field-error`** conosce i codici nuovi; i `[messages]` del progetto continuano a vincere.

**Al merge**: nessuno. Per adottare: un file di validatori di progetto con le stesse regole si cancella (il telefono con +39, o un importo che dipende da un altro campo, restano del progetto); un componente d'errore di campo con una mappa codici → chiavi diventa `app-field-error` con `[messages]` per i codici suoi; i riepiloghi scritti a mano diventano `app-error-summary` e `showFormErrors`; la conferma password confrontata a mano diventa `sameAs`. Le chiavi `fieldError*` e `errorSummary*` sono nuove in `basic`: una chiave del figlio con lo stesso nome in `addon` vince.

### Pronto per i siti grandi: sitemap spezzata in più file e orologio dei token iniettabile

Emerso misurando un figlio con molti dati (circa mille schede indicizzabili): il template regge fino a qualche decina di migliaia di pagine, e due limiti erano scritti nel codice come «non ancora fatto». Additivo: sotto i limiti non cambia niente.

- **Sitemap-index.** Oltre 50.000 URL o 50 MB per file (limiti del protocollo) `/sitemap.xml` diventa da sé un `<sitemapindex>` e le pagine escono da `/sitemap-1.xml`, `/sitemap-2.xml`… Entro i limiti è la stessa `<urlset>` unica di prima, byte per byte, e `robots.txt` non cambia. Le varianti-lingua di una pagina stanno sempre nello stesso file (le alternate hreflang puntano a URL dello stesso file); si contano i byte reali, non i caratteri; `<lastmod>` di una voce dell'indice è il più recente fra le sue pagine, omesso se nessuna ne ha uno. Con 25.000 pagine in due lingue si superano già i 50.000 URL. `buildSitemapSet` in `services/sitemap-xml.ts` (pura); `buildSitemapXml` resta com'era. Rotta `/sitemap-N.xml` (N senza zeri iniziali: `/sitemap-01.xml` è 404, un contenuto non ha due indirizzi). Variabile **`SITEMAP_MAX_URLS`** (1-50.000, `DOCKER_README.md`) per abbassare il tetto per file.
- **`ctx.fetchBackendPages<T>(path, { pageSize?, maxPages? })`** nella `dynamicParams`, accanto a `fetchBackendJson`: un catalogo grosso a pagine (`?page=N&pageSize=M`, array o `{ items: [] }`), invece di una risposta unica che può superare il timeout del proxy. Un backend che ignora `page` si ferma a `maxPages` con un errore chiaro. `DynamicParamsContext` ha un campo in più: un figlio che costruisce da sé un contesto di prova lo aggiunge.
- **Orologio dei token.** `AuthService` (claim `exp` e `loginTime`), `MemorySessionRevocation` e il controllo di scadenza del middleware JWT leggono il `TimeProvider` registrato in DI (di serie `TimeProvider.System`, registrato con `TryAdd`). Un test registra un orologio fisso e prova scadenza e revoca senza aspettare. Il controllo di scadenza è un `LifetimeValidator` dell'Engine con le stesse regole e le stesse eccezioni di quello di serie (IdentityModel 8.x non ha un punto di iniezione). I costruttori di `AuthService` e `MemorySessionRevocation` hanno un parametro in più **facoltativo**: `new AuthService(options)` funziona come prima.

**Al merge**: nessuno. Un figlio che registrava già `AddSingleton(TimeProvider.System)` (o un orologio fisso nei test) continua a funzionare: la sua registrazione, fatta dopo, vince; fatta prima, vince comunque sul `TryAdd`. Con più di 50.000 URL e un `dynamicParams` che scarica tutto in una volta, conviene passare a `fetchBackendPages`.

### Modifiche non salvate: un oggetto, un dialogo (`LeaveGuardService.registerDirty` e `confirmDiscard`)

Emerso in due figli: uno aveva un registro sopra `LeaveGuardService` con un dialogo «Salva / Non salvare / Annulla» e un solo dialogo per più editor; l'altro aveva lo stesso dialogo scritto a mano in due punti (una pagina e la `canClose` di una modale), con gli stessi testi duplicati. Additivo: `register({ dirty, confirm })` resta com'era.

- **`registerDirty({ dirty, save?, label?, message? }, destroyRef)`**: chi ha modifiche non salvate descrive il proprio stato con un oggetto e il dialogo è dell'Engine. Più editor sporchi nella stessa pagina producono **un solo dialogo** («…in più sezioni: FAQ, Orari»). Con `save` su **tutte** le voci sporche il dialogo ha tre vie (Salva / Non salvare / Annulla); se anche una sola non ha `save`, ne ha due (Esci senza salvare / Resta qui, in rosso): salvare le une e perdere le altre sarebbe ambiguo.
- **«Salva» è sicuro**: si esce solo se ogni `save` è riuscito **e** nessuna voce resta sporca; un salvataggio che lancia, rifiuta o non azzera `dirty` (una validazione che rifiuta) lascia l'utente dov'è, con la sua pagina. Niente eccezioni non gestite.
- **`confirmDiscard(only?)`**: la stessa domanda per le uscite che non sono navigazioni: la `canClose` di una modale (`confirmDiscard([{ dirty, label }])`, solo le proprie modifiche, senza coinvolgere il resto della pagina) o un cambio di scheda (senza argomenti: tutte le voci registrate). `canLeave()` la chiama dopo i `confirm` delle voci registrate con `register`.
- **Due navigazioni insieme** (un doppio clic) condividono lo stesso dialogo.
- **Chiavi nuove** in `basic.*.json`: `modificheNonSalvateTitolo`, `modificheNonSalvateTesto`, `modificheNonSalvateIn`, `modificheNonSalvateInPiu`, `modificheSalva`, `modificheNonSalvare`, `modificheEsci`, `modificheResta`. `message` sostituisce il testo di serie quando serve dire cosa si perde davvero.
- **`LeaveGuardService` ora inietta `NotificationService` e `TranslateService`** (nessun ciclo: verificato).

**Al merge**: nessuno. Per adottare: un registro di progetto con la stessa funzione (`UnsavedChangesService`) si cancella e gli editor chiamano `leaveGuard.registerDirty({ dirty, save, label }, destroyRef)`; un dialogo di uscita scritto a mano (pagina o `canClose`) diventa `registerDirty` / `confirmDiscard`, e le sue chiavi i18n duplicate si tolgono.

### Dai figli all'Engine: ritorno dopo il login, pagine per ruolo, testo senza accenti, controllo segmentato, errore di campo, hash password, revoca persistente

Emerso da un confronto fra i figli: lo stesso codice scritto più volte (la logica di ritorno nelle pagine di login, cinque copie del confronto senza accenti, `PasswordHasher` identico byte per byte in due progetti) e un buco che un figlio segnalava da sé (il DSL non poteva proteggere una pagina per ruolo). Tutto **additivo**: niente cambia finché un figlio non lo adotta.

- **Ritorno dopo il login** (`core/engine/login-return.ts`): `validReturnUrl` (solo indirizzi interni: un `//altro.it` o `/\altro.it` scritto in `?returnUrl=` vale `null`, niente open redirect), `loginUrlFrom`, `loginReturnTarget(params, lang, fallback)` (ordine: `returnUrl`, poi `returnPageType`, poi il ripiego). **`authGuard` ora manda anche `returnUrl`** (l'indirizzo esatto richiesto, parametri compresi, in base64url: una pagina `/scheda/:id` torna alla scheda, non alla home) accanto a `returnPageType`, che resta. Nuova direttiva **`appLoginLink`** (`<a appLoginLink>`): il link «Accedi» che riporta alla pagina in cui si è. La pagina di login di Dominio diventa una riga: `navigateByUrl(loginReturnTarget(...))` (la demo lo fa).
- **Pagine per ruolo**: `requiresRole: 'admin' | ['admin', 'editor']` nel DSL (basta un ruolo). Implica `requiresAuth` (login, SSR spento); chi è loggato senza il ruolo va a `/error/403`; su una pagina contenitore vale per il sottoalbero; `requiresAuth: false` insieme a `requiresRole` o un ruolo vuoto fermano il build. I ruoli si leggono da `roles` nel payload di sessione. La protezione vera resta `[Authorize(Roles = "...")]`. `roles` deve essere un array: una stringa non vale nessun ruolo (`'superadmin'` non è `'admin'`), e un `requiresRole` malformato nei dati della rotta chiude la pagina (403), non la apre. Padre e figlio con ruoli diversi li richiedono entrambi. Un figlio con un proprio `adminGuard` e un controllo da sé all'avvio delle pagine admin li sostituisce con la dichiarazione.
- **Testo senza maiuscole e accenti**: `core/engine/text-fold.ts` (`foldText`, `containsFolded`, `slugify`) e la gemella `Backend.Engine.TextFold` (`Fold`, `Slugify`): stesso risultato lato client e lato server (verificato su 20 000 stringhe casuali: accenti, segni combinanti, devanagari, sigma greco finale). Tolgono tutti i segni Unicode (categoria M), non solo gli accenti.
- **`app-segmented-control`**: scelta di una voce fra 2-6, come campo di form (`formControlName`/`ngModel`) o con `[(value)]`; varianti `group` e `pill`; bottoni da 44 px con `aria-pressed`. `YES_NO_OPTIONS` e `YES_NO_UNKNOWN_OPTIONS` per sì/no/non indicato. Chiavi `segmentedSi`, `segmentedNo`, `segmentedNonIndicato`.
- **`app-field-error`**: il messaggio sotto il campo, per i validatori di Angular (`required`, `email`, `minlength`, `maxlength`, `min`, `max`, `pattern`) e per i propri (`[messages]="{ codice: 'chiaveI18n' }"`); un errore `server` stringa passa com'è. Si lega al campo con `appFieldError`. Chiavi `fieldError*`.
- **`PasswordHasher`** (`Backend.Security`, `Engine/Security/PasswordHasher.cs`): PBKDF2-HMACSHA256, stesso formato `{iterazioni}.{sale}.{hash}` di quelli già salvati nei figli, più `NeedsRehash` e un tetto alle iterazioni lette da un hash salvato (`MaxIterations`, 10 milioni: un record manomesso non blocca il login). I nuovi hash usano 600 000 iterazioni (OWASP per SHA-256); quelli a 210 000 dei figli restano validi e `NeedsRehash` li segnala al primo login riuscito, che li riscrive. Un figlio che ne ha una copia propria (`Services/PasswordHasher.cs`) la cancella e cambia il `using`: gli hash già nel database restano validi.
- **Revoca sessione persistente**: base astratta `CachedSessionRevocation` (`Engine/Security/CachedSessionRevocation.cs`) per una `ISessionRevocation` che vive nel database. Si implementano tre metodi (`AccountKey`, `LoadState`, `SaveValidFrom`); stato in cache 30 secondi, `Forget`/`RevokeAccount` per l'effetto immediato, account inesistente o disabilitato = token respinto, token senza `loginTime` respinto se c'è una revoca. Un figlio con una revoca scritta a mano (per gruppo, per utente) la riscrive sopra questa base.

**Al merge**: nessuno. Per adottare: `login.component.ts` con `loginReturnTarget`; `requiresRole` al posto di un guard di progetto; `foldText`/`slugify`/`TextFold` al posto delle copie locali; `app-segmented-control`/`app-field-error` al posto di componenti propri equivalenti (chiavi `fieldError*`: le chiavi del figlio con lo stesso nome vanno in `addon`); `Backend.Security.PasswordHasher` al posto della copia.

### Il menu azioni a «⋮» si apre con un click (`app-action-menu`)

Emerso in un figlio: la scheda di un elemento e le card di un'area riservata avevano una fila di pulsanti (modifica, conferma, abilita, password…). Il menu contestuale dell'Engine c'era già, ma si apriva solo con tasto destro o pressione lunga: nessuno lo scopre da solo, e il figlio non poteva ridurre i pulsanti.

- **`ActionMenuComponent`** (`<app-action-menu [options] [label] [disabled]>`): il bottone «⋮» che apre con un click il menu di `[appContextMenu]`. Il menu si apre attaccato al bottone (popover sotto di lui e allineato al suo bordo destro, anche su touch: il bottom sheet in fondo allo schermo resta per il tasto destro e la pressione lunga, dove non c'è un bottone da cui «esca»); Escape, click fuori e focus di ritorno come il menu contestuale. L'altezza massima del menu sale da 24rem (22rem sotto `md`) a 28rem, sempre entro il viewport: otto voci con i separatori non scorrono più. Chiave i18n nuova: `actionMenuLabel` (`basic.*.json`).
- **`ContextMenuDirective`**: `exportAs: 'appContextMenu'` e `openFromElement(elemento?)`, per aprire il menu da codice ancorato a un elemento. Un clic sull'elemento mentre il menu è aperto lo chiude e non lo riapre nello stesso gesto.
- **Correzione**: dopo il tasto destro il browser emette un `auxclick` sull'elemento, che CDK contava come «clic fuori» e richiudeva subito il menu appena aperto; ora l'`auxclick` sull'host si ignora.

- **Interruttori a icona** (nuovi: `app-toggle-icon`, `app-favorite-action`; `app-like-action` ora poggia sulla base `BaseToggleActionComponent`). **`app-like-action` non cambia di serie**: stesso nome, selettore, aspetto e comportamento (permanente: lo stato è `[liked]`, lo aggiorna chi lo usa, il click non fa più niente da acceso, toast di conferma, il valore restituito da `action` è ignorato). Verificato con un confronto fianco a fianco col componente precedente. Il nuovo è opt-in: `[toggle]="true"` lo rende un interruttore che si accende e si spegne da sé (`action(prossimo: boolean)`, `false` per rifiutare); `icon`, `variant="icon"|"button"`, `tone`, `activeLabel`, `tabbable`, `disabled` cambiano l'aspetto e i nomi. `app-toggle-icon` è la base di presentazione (glifo, stato, evento `toggle`); `app-favorite-action` (stella) ha le stesse opzioni. Chiavi nuove in `basic.*.json`: `miPiaceTogli`, `preferitoAggiungiAzione`, `preferitoGiaAzione`, `preferitoTogliAzione`. **Da sapere (unica differenza nel DOM)**: tra `<app-like-action>` e il suo `<button>` ora c'è `<app-toggle-icon>` (aspetto e dimensioni identici, verificati). Uno stile o un test di un figlio che seleziona il figlio diretto (`app-like-action > button`) va cambiato in `app-like-action button`.
- **`app-paged-list`** (nuovo, `core/engine/components/paged-list/`): lista a pagine in cui il contenuto è di chi la usa (`ng-template [appPagedItems]` con il suo `@for`, più `appPagedEmpty` e `appPagedError` facoltativi) e il caricamento lo decide chi la istanzia (`[load]`: `{ page, pageSize }` → `{ items, total }`). Gestisce pagina, risposte in ritardo, spinner di caricamento (`app-loading`), errore con «Riprova», stato vuoto, paginazione e ritorno in cima a dati arrivati e disegnati; `[reloadOn]`, `[(page)]`, `pagination` (`top`/`both`/`none`, con `goTo` nel template), `reload()`. Include **`app-pagination`** (nuovo, usabile da solo) e le chiavi `pagination*`/`pagedList*` in `basic.*.json`. Un figlio con un suo `app-paginazione` può sostituirlo con `app-pagination` (stesse tre input, `[page] [total] [pageSize]`, output `(pageChange)`).
- **`core/engine/scroll.ts`** (nuovo): `nextPaint()` e `scrollToAfterPaint(el)`. Lo scroll verso un elenco che si ricarica va fatto dopo la risposta e dopo il disegno: prima, se la pagina cambia altezza, si resta in fondo.
- **`core/engine/input-parsers.ts`** (nuovo): `parseLooseInteger`, `parseLooseDecimal`, `parseLooseCoordinate`, la lettura tollerante di numeri scritti a mano («1.200,50», «6 €», «circa 40», «44.5 N»; `locale` per sciogliere «1.200» / «1,200», S e W per le coordinate).
- **Test automatici con login in parallelo**: `Security.ApiConfig.RateLimiting.Login` (5 richieste al minuto per IP, di serie) blocca i browser di prova lanciati insieme; nel `.local` di sviluppo si alza o si spegne (`Enabled: false`), mai in produzione.
- **`NotificationService.toast` — `opts.position`**: dove compare il toast, uno fra nove nomi (`'top'`, `'top-left'`, `'top-right'`, `'center'`… `'bottom-right'`), tradotti nel servizio nelle posizioni di SweetAlert2. Default invariato (`'top-right'`). La durata si sceglieva già con `opts.durationMs`; ora è documentata accanto alla posizione nella tabella di `frontend/README.md`.
- **`[appContextMenu]` — pressione lunga sul «⋮»**: il click sintetico che il browser emette al rilascio non sostituisce più il foglio appena aperto con il popover agganciato al bottone (restava il popover, non il foglio).
- **`NotificationService.confirm({ danger: true })`**: per le azioni che tolgono qualcosa (elimina, esci senza salvare, «ha chiuso») il pulsante di conferma è rosso e il focus parte su «Annulla», così un Invio distratto non cancella niente. Di serie la conferma resta verde.
- **`NotificationService.handleApiError`**: un 401 su un'azione senza testi propri non dice più «Non autorizzato… per accedere a questa pagina» (è la pagina negata dal guard) ma «Sessione scaduta: accedi di nuovo per continuare» (chiavi `sessioneScadutaTitolo`/`sessioneScadutaDescrizione` in `basic.*.json`, testo generico: un figlio con un motivo in più, come una sessione chiusa da un amministratore, le sovrascrive in `addon.<lang>.json`).

Con una sola azione per riga un pulsante dedicato resta preferibile: il menu aggiunge un clic. Vedi `frontend/README.md`, «Il bottone «⋮» a click».

**Al merge**: nessuno. Un figlio che aveva un proprio componente per il «⋮» (con un `contextmenu` sintetico sulla directive) può sostituirlo con `app-action-menu` e cancellarlo.

### La data di ultimo aggiornamento di una pagina si dichiara nel `contentLoader` (`info.updatedOn`)

Emerso in un figlio: la scheda di un elemento ha una data vera (l'ultima volta che è stata aggiornata), da mettere in `og:updated_time` e nel `dateModified` del JSON-LD al posto della data di build. L'unica via era sovrascrivere `pageUpdatedOn()` nel componente, mentre titolo, descrizione, `noindex` e dati strutturati dinamici si dichiarano tutti nel `contentLoader` della pagina.

- **`info.updatedOn`** nell'esito del `contentLoader` (`Date` o stringa ISO 8601), insieme a titolo, descrizione e `noindex`: è un metadato della pagina come gli altri. Il tipo dell'`info` di un `contentLoader` ora ha un nome, `ContentLoaderInfo`. `normalizeUpdatedOn` (`siteBuilder.ts`) trasforma una `Date` in `YYYY-MM-DD` e scarta una data non valida; nel `PageInfo` risolto (`PageInfo.updatedOn`) arriva già in ISO.
- **`PageBaseComponent`**: `updatedTime` è `pageUpdatedOn()` se il componente la sovrascrive, altrimenti l'`info.updatedOn` del resolver. `PolicyComponent` non cambia.
- **`PageMetaService`**: una pagina senza data torna alla data di build. Prima, navigando nel browser, `og:updated_time` restava quello della pagina precedente. La data di build si ricorda nell'attributo `data-build` del meta, perché il browser che idrata una pagina SSR la trova già sovrascritta.

Provato con 23 pagine fittizie su una rotta dinamica (date come `Date`, come stringa, con l'ora, assenti, `null` e non valide), in SSR e nella navigazione del browser.

**Al merge**: nessuno. Un figlio che sovrascrive `pageUpdatedOn()` con una data presa dal contenuto risolto può spostarla nell'`info.updatedOn` del `contentLoader` e togliere l'override; lasciarlo funziona uguale. Ricetta in `frontend/README.md` «Data di ultimo aggiornamento della pagina (`info.updatedOn`)». Il commit `5599e22` aveva messo `updatedOn` fuori da `info`, accanto a `content`: chi l'avesse già usato lì lo sposta dentro `info` (`tsc` lo segnala).

### Nell'anteprima social la descrizione va a capo (`/cdn-cgi/preview`)

Emerso in un figlio: la descrizione sotto il titolo stava su una riga sola. Una descrizione con più dati, come «tipo · luogo · posti · costo · servizi», perdeva tutta la coda, cioè proprio i dati che servono a chi riceve il link.

- **`PreviewBuilder`**: la descrizione va a capo fino a tre righe (`MAX_SUBTITLE_LINES`); oltre si chiude con «…». Lo spazio che occupa davvero si toglie a quello del titolo, che resta di tre righe al massimo.
- **Cache delle anteprime**: la chiave porta `LAYOUT_VERSION`, così un cambio d'impaginazione non resta nascosto dietro le immagini già generate, anche con `IMAGE_CACHE_DIR` su un volume che sopravvive ai deploy.

La larghezza del testo si misura con le metriche del font del sito. Se quel font non è installato dove gira il server (in locale su Windows, per esempio), il testo viene disegnato con un font di riserva più largo e può uscire dal bordo destro. Nel container i font del catalogo ci sono.

**Al merge**: nessuno.

### Le anteprime social non finiscono più nel report di indicizzazione (`/cdn-cgi/preview`)

Emerso in un figlio: Search Console elencava decine di URL `/cdn-cgi/preview?p=…` come «Pagina scansionata, ma attualmente non indicizzata». Sono le immagini `og:image` generate dall'Engine: Google le trova nei meta tag e le scansiona come se fossero pagine, una per pagina del sito. Non toglievano nulla all'indicizzazione vera, ma sporcavano il report e consumavano scansioni.

- **`server.ts`**: le risposte di `/cdn-cgi/preview` portano `X-Robots-Tag: noindex`. Gli asset immagine e i font restano fuori da questa regola; niente `Disallow` in `robots.txt`, che impedirebbe a Google di vedere le anteprime.

**Al merge**: nessuno. Nel report le voci spariscono da sole, via via che Google riscansiona gli URL.

### Il login resta attivo in una nuova scheda e dopo la chiusura del browser

Il JWT stava in `sessionStorage`: per scheda, azzerato alla chiusura. Aprire un link del sito in una scheda nuova, o riaprire il browser, chiedeva di nuovo il login anche con un token ancora valido. Ora sta in `localStorage`, la persistenza standard dei siti con sessione: finché il token non scade o l'utente esce, ogni scheda lo rilegge da lì all'avvio (`restoreSession()`). La durata non cambia (`Security.Token.ExpirationSeconds`, 50 minuti di serie, nessun refresh token), e le schede non si parlano.

- **`TokenService`**: `localStorage` al posto di `sessionStorage`, con `try/catch` (storage bloccato = la sessione vive solo in memoria). Le operazioni su token scaduti o malformati non cancellano una sessione valida già attiva; un timer già accodato per un token precedente non può scollegare il login più recente. Alla scadenza si rimuove dallo storage solo il token scaduto (anche tra schede), e `ngOnDestroy` ferma il timer senza cancellare lo storage (distruggere il servizio non è un logout).
- **Voce `bearerToken`** (`ENGINE_COOKIE_MAP`): mezzo `local`, sempre Technical ed essenziale (esente da consenso, mai cancellata dalla revoca). In Cookie Policy la durata è «Fino alla scadenza della sessione o all'uscita» (`durataAccessoListaCookie`), la descrizione non parla più di chiusura della scheda. `durationKey` ora vale anche per le voci `local` (prima solo cookie): senza, sarebbe uscito «Persistente».
- **Informativa privacy (parte `login`, it/en)**: la sessione resta nel browser del dispositivo e termina alla scadenza o all'uscita, non più «alla chiusura della scheda».
- **Limiti dichiarati** in `frontend/README.md` «Ciclo di Vita del Token»: il logout in una scheda non slogga le altre già aperte (tengono il token in memoria fino a `exp`), e il token è leggibile da script della pagina. Cade il limite PWA descritto prima (logout al rilancio dell'app installata).

**Al merge**: nessuno. Dopo il deploy, chi era loggato con il token in `sessionStorage` si ritrova sloggato una volta sola. Un figlio che ha ricopiato testo `login` della Privacy Policy con `markdown` proprio deve aggiornarlo a mano.

### Un'immagine cambiata non resta più quella vecchia (`/cdn-cgi/asset`)

Emerso in un figlio: sostituito `favicon.png`, l'icona della navbar (`/cdn-cgi/asset?id=favIcon&w=125`) restava la vecchia. Due cause. Sul server la copia ridimensionata su disco aveva come chiave solo id, larghezza e formato: la copia AVIF generata prima del cambio continuava a essere servita (la WebP, generata dopo, era giusta). Nel browser la risposta era `immutable` per un anno su un URL che non cambia col file: chi l'aveva già vista la teneva.

- **Copia su disco**: la chiave porta l'impronta del contenuto sorgente (`server/asset-fingerprint.ts`, SHA-1 a 12 caratteri). Un file cambiato genera una copia nuova; quella vecchia non la chiede più nessuno ed è la prima che lo sweep LRU scarta.
- **Cache del browser**: gli asset di `mapping.json` rispondono `no-cache` con l'impronta come ETag, come ogni altro statico senza hash nel nome. Il browser tiene la copia e chiede se è cambiata: 304 finché è quella, l'immagine nuova appena il file cambia. L'URL non porta versioni. Restano `immutable` i blob, perché lo slug non cambia mai contenuto. `Last-Modified` non c'è più sulle copie in cache, il cui mtime si rinfresca a ogni accesso.
- **`/cdn-cgi/preview`**: la chiave dell'anteprima social include le impronte della favicon e dell'immagine di sfondo, e la risposta non è più `immutable` (l'URL porta la versione del sito, non quella dei file).

**Al merge**: nessuno. Le miniature già su disco hanno il nome vecchio e si rigenerano al primo accesso. Un limite, una volta sola: chi ha già in cache un asset ricevuto con la vecchia risposta `immutable` lo tiene fino alla scadenza (un anno dalla visita), perché l'URL è lo stesso e il browser non lo richiede. Conta solo se quell'immagine cambia; Ctrl+F5 la aggiorna subito.

### Trasparenze: anche le utility `opacity-*` nei template

Completa "Niente più trasparenze per attenuare" (sotto), che aveva guardato solo gli stili: le descrizioni delle categorie nel banner cookie erano `opacity-75`, testo al 75%; ora `text-body-secondary`, garantito su ogni superficie. Le icone del componente orari (`app-opening-hours`) perdono la stessa classe. Resta `opacity-25` sugli `<hr>` decorativi, che è già l'opacità di serie di Bootstrap per `hr`.

**Al merge**: nessuno.

### `text-body-secondary` al posto di `text-muted`

`text-muted` è deprecata da Bootstrap 5.3, che la tiene solo per compatibilità: stesso colore (`--bs-secondary-color`), quindi nessun cambio visivo. L'Engine (style guide, pagine legali), le pagine demo e il README usano ora `text-body-secondary`.

**Al merge**: `pages/home` e `pages/che-faccio` sono Dominio. Se il figlio li ha riscritti o cancellati, il merge va in conflitto: vince il figlio (`git checkout --ours -- <path>`, o `git rm` per un file che il figlio aveva tolto). Nel codice di progetto la sostituzione è la stessa, classe per classe.

### Niente più trasparenze per attenuare, niente aloni al posto dell'anello di focus

Dopo il footer (voce sotto), lo stesso schema nel resto dell'Engine: elementi resi "defilati" con `opacity`, un'abitudine che non regge con i colori garantiti dal motore. Una trasparenza mescola il primo piano con lo sfondo e ne abbassa il contrasto di quanto vuole, sotto il 4.5:1 del testo (WCAG 1.4.3) o il 3:1 dei controlli (1.4.11), soprattutto con un colore "duro" come `colori.testo`. Ora un elemento secondario lo è per corpo, peso o col tono secondario del tema (`--bs-secondary-color`), che ha già il suo contrasto garantito; uno stato si segnala con forma o sottolineatura.

- **FAB** (torna su, cookie): sempre opachi (prima 0.85, piena solo all'hover). Il focus è l'anello di tutto il sito invece di un alone al 22% del colore del testo.
- **FAB cookie `'discreto'`**: più piccolo e basta, non più al 55% di opacità. Resta il default.
- **Breadcrumb**: separatore col tono secondario invece del testo al 40%; puntini senza trasparenza; hover e focus dei link con la sottolineatura invece di un bagliore (`text-shadow`).
- **Banner cookie**: link all'hover con sottolineatura più spessa invece che trasparenti; freccia delle categorie sempre piena, lo stato lo dà la rotazione.
- **Icona del link esterno** in navbar, **icona dello stato vuoto** (`app-empty-state`), **icone con `lift`** all'hover: senza trasparenza.
- **Menu contestuale**: focus da tastiera con un anello pieno nel colore del testo invece di un bordo interno al 40%.

Restano, apposta: l'`opacity` degli elementi disabilitati (menu contestuale, come Bootstrap: WCAG esclude i controlli inattivi dal contrasto), le dissolvenze di comparsa e scomparsa (barra di navigazione, apertura del menu contestuale: transizioni, non stati), e il finto grassetto con `text-shadow` nell'evidenziazione dell'editor Markdown, dove un grassetto vero cambierebbe la larghezza dei glifi e disallineerebbe lo strato colorato dalla textarea.

**Al merge**: nessuno. Nel figlio cambia solo l'aspetto: FAB e icone un filo più marcati, separatori del breadcrumb nel tono secondario.

### Footer: niente trasparenza sul testo, che può essere `colori.testo`

L'audit live di un figlio con `colori.testo` (sabbia su bordeaux, 5.5:1) ha bocciato la riga del copyright su ogni pagina col footer: `.footer-fineprint` aveva `opacity: 0.75`, che mescola il testo con lo sfondo e lo portava a 3.85:1. Reggeva solo sul testo calcolato, quasi bianco o quasi nero e con margine; un colore "duro" è garantito a 4.5:1 e basta, e qualunque trasparenza lo porta sotto. Stesso difetto, ancora non emerso, sul titolo dei sottogruppi del footer (`opacity: 0.85`, 4.48:1).

- `.footer-fineprint` resta defilata per corpo (`--fs-xs`), senza `opacity`.
- `.footer-subgroup-title` perde l'`opacity`: lo distinguono già `small` e `fw-semibold`.

**Al merge**: nessuno. Un figlio che avesse riportato a mano l'opacità a 1 negli stili di progetto può togliere la regola.

### Budget del bundle iniziale: `1200kB`/`1250kB`, deciso dall'Engine per tutti

Il budget `initial` di `angular.json` passa da `960kB`/`1000kB` a `1200kB` (warning) / `1250kB` (errore). Prima ogni figlio alzava il proprio (Gaming `1050kB`/`1100kB`, Agnese `970kB`/`1000kB`); ora il numero è uno, lo tiene l'Engine e si alza qui. Il budget per stile di componente resta del figlio.

**Al merge**: un figlio che aveva un budget `initial` suo va in conflitto su `angular.json`; si tiene quello del template.

### Dipendenze: `proxy-addr` critical, Angular 21.2.25/21.2.26

Un advisory nuovo su `proxy-addr` (critical, IP spoofing via IPv4 mappato in IPv6, da `express`) mandava in rosso l'audit npm della CI senza modifiche al codice.

- `npm audit fix --omit=dev`: `proxy-addr`, `compression` 1.8.2, `sharp` 0.35.5. Solo il lock.
- `ng update @angular/core@21 @angular/cli@21 @angular/ssr@21`: framework 21.2.25, `build`/`cli`/`ssr` 21.2.26 (i due gruppi hanno numerazioni di patch diverse). Chiude il critical su `piscina` in `@angular/build` e gli avvisi su `@modelcontextprotocol/sdk` e `fast-uri`. Resta `braces` (high, via `http-proxy-middleware`): non c'è ancora una versione corretta, e `--force` riporterebbe il proxy alla 0.2.0.

**Al merge**: `package.json` si fonde da solo; `package-lock.json` va in conflitto se il figlio ha dipendenze proprie. Si risolve partendo dal lock del template, con `node_modules` cancellato (`git show template/main:frontend/package-lock.json > frontend/package-lock.json`, `rm -rf node_modules`, `npm install`): `npm install` sopra il lock del figlio o sui `node_modules` vecchi si ferma (ERESOLVE), perché i pacchetti `@angular/*` si richiedono a vicenda alla versione esatta.

### Deploy: più installazioni dello stesso progetto sulla stessa VPS (`deploy-istanza`)

Due cartelle con lo stesso repo (produzione e prova) avevano lo stesso `COMPOSE_PROJECT_NAME`, slug di `project.name`: il deploy della seconda prendeva i container della prima e ne montava gli stessi volumi, quindi gli stessi dati. Ora `"deploy-istanza": "prova"` nel `global-settings.local.json` di un'installazione si aggiunge al nome (`agnese-subacchi-prova`): container, volumi, rete, immagini di prova e backup separati. Solo nel `.local`: nel file base, committato, è rifiutata. Il nome mostrato sul sito non cambia.

Il nome lo calcola ora una funzione sola, `br1_compose_project_name` in `scripts/lib/br1-config.sh`, e lo prendono da lì `deploy.sh`, `deploy-release.sh`, `backup.sh`, `public-test.sh` e la CI. Prima `backup.sh` e il passo "Butta giù" della CI lo ricalcolavano da soli dal file base: con un nome diverso nel `.local` il backup avrebbe copiato i volumi di un'altra installazione. `backup.sh` cerca la libreria dalla radice del progetto, così funziona sia nel repo sia nel deploy bundle.

**Al merge**: nessuno. Senza `deploy-istanza` il nome è quello di sempre e i volumi esistenti restano gli stessi. Aggiungerla a un'installazione già pubblicata la rinomina: il deploy successivo parte da volumi nuovi e vuoti (vedi `DOCKER_README.md`).

### Design system: `success`/`warning`/`danger` in palette, `elevazione` come gruppo con gli angoli, campionario

- **`colori.palette`** accetta anche `success`, `warning` e `danger`, che sostituiscono quelli di Bootstrap come già `secondary` e `info`: fill esatto, variante leggibile come testo, avviso del build sotto 3:1. Arrivano a bottoni, alert, `.text-*` e alla validazione dei moduli; nel tono scuro anche i bordi dei campi validi e non validi, che Bootstrap fissa a `$green-300`/`$red-300`. Prima erano nomi rifiutati: un sito bordeaux restava col `danger` di serie, che sembra il brand.
- **`elevazione` diventa un gruppo**, `{ ombra, angoli }`. `ombra` (`'piatta'` / `'sospesa'` / `'flottante'`) sono le ombre di prima. `angoli` (`'vivi'` / `'morbidi'` / `'tondi'`) è il raggio d'angolo di tutto il sito, scelto insieme: pannello, dropdown e menu (`--elevazioneRaggio`, che prima veniva dall'ombra) e la scala `$border-radius-*` di Bootstrap per bottoni, campi, card, badge e `.rounded-*`, che prima restava quella di serie. Ombra e angoli ora si combinano liberamente. Default `{ ombra: 'sospesa', angoli: 'morbidi' }`: senza il campo il CSS compilato è identico byte per byte.
- **`colori.campioni`** e **`campionario()`**: i colori del brand dichiarati una volta e usati per riferimento dagli altri campi (`testo: c.sabbia`, `palette: { info: c.ocra }`), controllati da `tsc` (un nome sbagliato è un errore col suggerimento, un valore senza `#` è rifiutato dal tipo). Non generano classi, solo le variabili `--campione<Nome>`. Dichiarato un campionario, è la sola fonte dei colori: la validazione rifiuta un `sfondo`, `testo`, voce di `palette` o `smoke.color` che non sia uno dei campioni (per valore, quindi anche scritto a mano), e `generate:statics` avvisa se `site.colorTema` non c'è. Senza campionario nessun controllo nuovo.

**Al merge (breaking)**: un design system con `elevazione: '<valore>'` non passa più la validazione, che indica la riga da scrivere. `elevazione: 'sospesa'` → `elevazione: { ombra: 'sospesa' }` (o niente: è il default), identico. `elevazione: 'flottante'` → `{ ombra: 'flottante', angoli: 'tondi' }` per tenere il raggio di 1.25rem del pannello (bottoni e campi diventano anche loro più tondi). `elevazione: 'piatta'` aveva il pannello a 0.35rem, che non ha un equivalente esatto: `{ ombra: 'piatta' }` lo porta a 0.85rem, `{ ombra: 'piatta', angoli: 'vivi' }` a spigolo. Nessuno degli 8 preset del template usava `elevazione`. Ogni colore semantico sostituito pesa sul bundle iniziale come una voce di palette (qualche kB per tono).

### Design system: colore del testo, scala dei caratteri, icone social del tema; `itemClass` sui gruppi del footer

Quattro richieste nate su un figlio (testo sabbia su un sito bordeaux, un Garamond che a 16px si leggeva piccolo, contatti a destra, icona Instagram bianca come quella dell'email) che lì si potevano fare solo riscrivendo token dell'Engine negli stili di progetto. Ora sono campi del design system, o un difetto corretto.

- **`colori.testo`** (hex): colore esatto di testo e titoli nei due toni, al posto del quasi nero o quasi bianco calcolato. Override "duro" come un fill di palette: nessuna correzione, ma `generate:statics` scrive un avviso per testo e titoli sotto 4.5:1 su una superficie di un tono mostrato (`AppearanceService.auditTextContrast`). Lo segue il testo di navbar e footer con `navbar.superficie: 'body'`, e il testo attenuato ne prende la tinta, tarato come sempre su tutte le superfici. Nuovo token di palette `colorEmphasis*` (il titolo calcolato), che alimenta `$body-emphasis-color`: senza `colori.testo` vale quanto il titolo, come prima.
- **`font.scala`** (numero, 0.875–1.5, default `1`): base del rem in percentuale (`--fontScala`, `html { font-size }` in `_base.scss`); corpo, titoli, `--fs-*`, spazi e controlli in rem crescono insieme. Con `1` il CSS compilato differisce solo per quella riga e per il token.
- **`iconeSocial`** (`'marchio'` / `'tema'`, default `'marchio'`): con `'tema'` le pastiglie di `app-social-link`, WhatsApp e Telegram prendono i colori del tema, come email e telefono (i glifi a disco in negativo, la "G" di Google resta a colori). Unica fonte `brandColors`.
- **Footer**: `itemClass` su un gruppo di primo livello (`f.addGroup(..., { itemClass })`) arrivava fino al componente ma non veniva applicato alla colonna; ora c'è, come già nei sottogruppi e nella navbar. Con `{ itemClass: 'text-end' }` una colonna si allinea a destra, titolo compreso.

- **Avvisi di palette contati come ripieghi**: un colore di `colori.palette` sotto 3:1 sul fondo (l'avviso di `auditPaletteContrast`) finiva nella riga «N ripieghi di contrasto su nero/bianco… i colori restano leggibili», con il nome del token al posto della funzione e senza dire quale colore né quanto: un terracotta a 2.35:1 su bordeaux usciva come «4 ripieghi (colorSecondaryLt ×2, colorSecondaryDk ×2)». Ora è una riga per avviso, col colore, la superficie e il rapporto, solo sui toni che il sito mostra; il conteggio dei ripieghi veri non cambia.

**Al merge**: nessun cambiamento visibile per chi non usa i campi nuovi. Chi ha un colore di palette poco staccato dal fondo vede ora, al build, l'avviso che prima era nascosto. Un figlio che aveva ottenuto gli stessi effetti negli stili di progetto (token di testo riscritti, `font-size` su `html`, un componente che azzera i colori di `app-social-link`, selettori sulla struttura del footer) può sostituirli coi campi del design system.

### Privacy Policy: riepilogo coerente, niente rimandi a sezioni assenti, cookie e contatti sempre detti

Tre difetti segnalati sulla policy di un figlio, tutti nei default dell'Engine:

- **Riepilogo "in sintesi"**: con log di durata diversa (accessi 4 settimane, errori 10) diceva «non più di 10 settimane», in contrasto col dettaglio. Ora dà l'intervallo («da 4 a 10 settimane, a seconda del tipo di registro», chiave `navSintesiConservazioneIntervallo`); con durata unica non cambia nulla.
- **`privacy/outro`**: *Obbligatorietà* e *Destinatari* rimandavano a «la loro sezione» e alle «sezioni precedenti», che su un sito senza funzioni attive non esistono. Ora il testo regge in ogni configurazione, senza rimandi.
- **Varianti `off/` di serie**: `privacy/cookiePolicy/off` (nessun cookie né tracciamento, nessun consenso richiesto) e `privacy/form/off` («Contatti via email»: trattamento dei dati di chi scrive al titolare, con base giuridica, conservazione, conferimento e destinatari). Compaiono solo a funzione spenta e cedono il posto alle parti normali appena la funzione si accende.

- **Resilienza dei dati del VPS**: la frase sui log degli errori usa le parentesi invece delle virgole (in inglese, con accessi, errori e log applicativi nello stesso gruppo, usciva «warning,, and»); `TranslateService.translate` sostituisce i segnaposto in un solo passaggio, così un nome di fornitore che contiene `{1}` o `$&` si legge com'è. Provati ~70 file `hosting-info` (validi insoliti e non validi): nessun crash, i non validi fermano l'avvio con un messaggio che nomina il campo, e il markup nei nomi dei fornitori non arriva mai nell'HTML.

- **File dei fatti dell'installazione mancante = file vuoto**: `frontend.hostingInfo` (o `HOSTING_INFO_PATH`) che punta a un file assente, o a una cartella montata al suo posto da Docker, non ferma più l'avvio: il frontend lo segnala nel log e la Privacy Policy usa il testo generico sui dati di navigazione. Anche `scripts/lib/br1-config.sh` non interrompe più il deploy: avvisa e monta `/dev/null`. Un file presente ma non valido continua a fermare l'avvio con un errore che nomina il campo.

- **Un discorso, non un elenco**: i testi di serie della Privacy Policy sono riscritti in prosa. Niente puntini né etichette in grassetto («Base giuridica:», «Conservazione:», «Hosting:»): ogni sezione dice cosa succede, perché (con l'articolo del GDPR tra parentesi), per quanto tempo e a chi vanno i dati, con i dati dell'installazione (durate, fornitori, paese dei server) inseriti nelle frasi. Una sola voce, «il titolare», al posto del mix «trattiamo» / «il titolare» / «il sito»; il gergo (log, reverse proxy, CDN, responsabile del trattamento) è spiegato dove compare. Il server delle API ha frasi proprie («Questo server è ospitato da…»), la garanzia per i trasferimenti fuori SEE è una frase a sé, e i diritti dell'interessato sono un paragrafo. Cambiano le chiavi `nav*` e `inst*` di `basic.*.json`, le parti `privacy/*` e `privacy/outro`; chi le aveva ridefinite in `addon.*.json` o nei propri file tiene le sue.
- **Servizi di terze parti e permessi, dalla configurazione già presente**: nuova sezione «Servizi di terze parti», scritta da `security-headers.override.json` (host aggiunti alla CSP, con l'uso, e feature di Permissions-Policy aperte). Il template ammette solo il sito stesso e nega posizione, fotocamera e microfono: a file vuoto la policy dice che tutto arriva dal sito e che il sito non chiede quei permessi, e il browser lo fa rispettare. Aggiungere un embed (`frame-src`) o la geolocalizzazione aggiorna la policy da sola. Il README spiega come un figlio cambia una frase generata (esempio: nominare Google come fornitore di posta): chiave in `addon.*.json` o file Markdown proprio.
- **Pagine sorelle della Privacy**: stessa cura, stessa voce. **Termini di servizio**: da due righe a un testo breve (contenuti e proprietà intellettuale, uso corretto, link ad altri siti, disponibilità, modifiche), con le parti `TOS/login` («Account», solo con `Features.PublicLogin`) e `TOS/form` («Contenuti che invii», solo con `Features.Forms`) e `TOS/outro`. **Note legali**: la sezione «Hosting e gestione tecnica» la scrive l'Engine dai fatti (`Il sito è ospitato da OVH SAS…`, col paese dei server, e le API se altrove) al posto di «infrastruttura cloud»; `Responsabilità` e `Legge applicabile` passano in `legal/outro`. La sezione la scrive sempre l'Engine: un figlio con un proprio `legal/intro` che la conteneva la tolga dal file, altrimenti compare due volte. **Cookie Policy**: intro e GPC senza «crediamo»/«trattiamo», con ciò che la pagina elenca (a cosa servono, quanto durano, chi li gestisce). **Al merge**: i figli che avevano propri `TOS/intro`, `legal/intro` o `legal/outro` li tengono.
- **«Contatti via email» solo se c'è un recapito**: la sezione a moduli spenti rimanda ai recapiti della pagina, quindi `PolicyComponent` la mostra solo se l'identità disponibile a render (`IdentityService`, la stessa del footer, da qualunque fonte arrivi) dà un'email o una PEC. Nessun controllo su file JSON di identità; senza identità (backend giù, non configurata) la sezione non c'è. `LegalContent` guadagna `sectionNames` (parallelo a `sections`).
- **Secondo giro di lettura critica** (su una policy reale, con il suo JSON): il riepilogo non dice più «se ce ne sono» ma rimanda a dettagli, altri trattamenti e diritti; **Destinatari** non è più testo fisso in `privacy/outro` ma è scritto dai fatti (chi ospita il sito, CDN e server delle API per nome; a funzione accesa il fornitore di posta e il servizio di notifica degli errori, per categoria; i fornitori degli strumenti della Cookie Policy: mai «come l'invio di email» se la posta non c'è); con `ipAnonimizzato: false` dichiarato il testo dice che l'IP è registrato per intero; se il log degli errori salva meno campi di quello degli accessi, la policy lo dice («I log degli errori contengono soltanto…»); la frase «può restare soltanto ciò che serve» della variante senza cookie è tolta; il paragrafo sull'art. 11 dice cosa fare (indicare IP e orario della visita). **Al merge**: chi ha un proprio `outro/` con una sezione «Destinatari» la tolga, altrimenti compare due volte.
- **Copie di sicurezza, una chiave sola**: nuova sezione «Copie di sicurezza», da `Backup.Retention` in `global-settings.json` (numero di copie), non dal file del VPS (condiviso fra i siti dello stesso server). Posta e segnalazioni di errore invece non portano nulla di nuovo nella pagina: l'informativa ne nomina la categoria (fornitore di posta, servizio di notifica) fra i Destinatari, non l'host di `Mail.Host` o del webhook, che sarebbe ricognizione gratuita su `/internal/legal-facts` e in ogni pagina, e legalmente non dice chi è il fornitore; chi vuole nominarlo ridefinisce `destPosta`/`destSegnalazioni` in `addon.*.json`. `scripts/backup.sh` lo legge come default di `RETENTION` (la variabile vince; senza nulla, 14 come prima): una sola fonte per lo script e per la policy. Dichiarare `Backup` attiva anche il backup nel deploy: `deploy.sh` e `deploy-release.sh` lanciano `backup.sh` (con `Retention`) prima di pubblicare il backend, senza container in più; un backup fallito avvisa ma non blocca. Senza `Backup` né backup nel deploy né frase nella policy. Un `Backup` non valido ferma l'avvio con un messaggio che nomina il campo.

- **Testi che reggono a ogni configurazione**: `privacy/outro` e `TOS/outro` non dicono più che la data di aggiornamento «è indicata in alto», vera solo con `updated` nello slot (facoltativo): la data, se c'è, la mostra già l'Engine sotto il titolo. Le frasi sul paese dei server sono prosa anche in italiano («I server si trovano in Francia, all'interno dell'Unione europea»), non «Paese in cui si trovano i server: …»; uno schema nudo nella CSP (`https:`) si legge «qualsiasi sito» nella lingua della pagina, non in italiano fisso; l'IP nelle frasi «I log degli errori contengono soltanto…» porta la stessa qualifica (anonimo, per intero) dell'elenco principale.

**Al merge**: la policy dei figli cambia da sola. Chi aveva già un proprio `outro/` o `off/` li tiene (il file di progetto vince al merge); chi vuole i nuovi testi li riprende dal template.

### Audit: due codici Pa11y non decidibili in meno

`scripts/test/pa11y.json` ignora anche `G145.Abs` (gemello di `G18.Abs`, per il testo grande) e `H67.2` (avviso su ogni `alt=""`, cioè su ogni immagine decorativa scritta correttamente: le immagini senza `alt` le boccia comunque axe). Motivazione in `live-audit.mjs`. Restano attivi `G18.BgImage`, `G145.BgImage` e `G18.Alpha`, avvisi reali.

**Al merge**: nessuno. Chi aveva un proprio `ignore` in `pa11y.json` lo unisce a mano; lo scaffold vince il template.

### Proxy dev: la porta del backend da `BACKEND_ORIGIN`

`proxy.local.conf.cjs` puntava sempre a `localhost:5000`. Ora legge `BACKEND_ORIGIN` (la stessa variabile del Node SSR), con la 5000 come default: chi lavora su più progetti in parallelo può avere il backend su un'altra porta. Senza la variabile il comportamento non cambia. `proxy.docker.conf.cjs` resta com'è: il suo target è l'hostname di rete Docker (`backend:8080`).

**Al merge**: nessuno.

### Audit pulito: da ~300 avvisi Pa11y a 7, e le citazioni Markdown finalmente citazioni

Quasi tutti gli avvisi (≈280 su 298) erano il breadcrumb, con lo sfondo `rgba()` e `backdrop-filter` che nessun controllo di contrasto sa risolvere.

- **Breadcrumb**: la pillola è piena (`color-mix` fra tinta del testo e superficie, stesso 12%), senza `backdrop-filter`: il blur sopra una superficie piatta non si vedeva.
- **Campioni di colore** (style guide, `/che-faccio`): classe `swatch-var` con `[style.--swatch-bg]`/`[style.--swatch-fg]` al posto di `color` e `background-color` inline (HTML_CodeSniffer F24).
- **Editor Markdown**: il testo dello strato di input si nasconde con `-webkit-text-fill-color: transparent`, non con `color: transparent`.
- **Citazioni Markdown**: `> testo` esce con le classi Bootstrap del blockquote (barra a sinistra, corpo normale). Il riepilogo "In sintesi" delle pagine legali era già una citazione, ma senza nessuno stile: si leggeva come un paragrafo in grassetto.

**Avvisi axe non decidibili**: le voci `needsFurtherReview` di axe ("testo su un `background-image`", "elemento sovrapposto"…) non sono un avvertimento sul sito ma il controllo che dichiara di non poter decidere. `live-audit.mjs` non le elenca più fra gli avvisi: le conta a parte, una riga per pagina. Gli avvisi di HTML_CodeSniffer restano tutti (`G18.BgImage`, `G18.Alpha`, `F24`…). Restano 7 avvisi, tutti sulla `<select>` di `/che-faccio` (freccia di Bootstrap come `background-image`, nessun interruttore).

**Al merge**: chi scriveva `>` nel Markdown vede ora la barra.

### Banner cookie senza opacità in ingresso, e un audit che aspetta le animazioni

L'audit live di un derivato ha bocciato una pagina con un loop di rendering pesante: i tre pulsanti del banner ("Rifiuta tutto", "Accetta tutto", "Salva scelte") risultavano sotto contrasto, con warning anche su summary, primo blocco di testo e link. Riprodotto fermando l'animazione d'ingresso a metà: con `opacity` a 0,68 axe mescola il testo con lo sfondo. Sotto carico il campionamento cadeva a metà animazione (`wait: 400` fisso).

- **Banner**: `cookieBarEnter` anima solo `transform`, mai `opacity`; il testo non è mai semitrasparente. `prefers-reduced-motion` invariato.
- **Audit** (`scripts/test/live-audit.mjs`): prima di ogni giro Pa11y la pagina si apre e attende che `document.getAnimations()` sia vuoto (tetto 5 s), poi passa a Pa11y con `page` + `ignoreUrl`.
- **Configurazione Pa11y** (`scripts/test/pa11y.json`): `ignore` per due codici non risolvibili nel markup, `G18.Abs` (sfondo non determinabile su elementi assoluti: skip-link, `role="status"`, `.visually-hidden`) e `1_4_10.C32,C31,C33,C38,SCR34,G206` (barra fissa del banner, che non scorre in due dimensioni). Motivazione in `live-audit.mjs`. `G18.BgImage`, `G145.BgImage` e `G18.Alpha` restano attivi. `ignore` vale per entrambi i giri (axe e htmlcs).
- **ARIA**: `aria-controls` ora c'è solo a menu aperto (dropdown e sottomenu della navbar, selettore lingua, hamburger, campanella): axe segnalava come da verificare un `aria-controls` con `aria-expanded="false"`, su ogni pagina. Il supporto reale di `aria-controls` è comunque scarso; nessun comportamento osservabile cambia.

**Al merge**: nessuno. Chi aveva un proprio `ignore` in `pa11y.json` lo unisce a mano; lo scaffold vince il template.

### Una pagina, una istanza: niente più stato residuo al cambio parametri

Navigando fra due URL della stessa rotta parametrica (`/generatori/a` → `/generatori/b`) Angular riusava il componente e rieseguiva solo il resolver: cambiava il contenuto risolto, non lo stato locale (risultato generato, form, timer). Nuova `EngineRouteReuseStrategy` (`core/engine/route-reuse.ts`, registrata in `app.config.ts`): la rotta si riusa solo se coincidono anche i parametri di percorso; i query param non contano. Opt-out per pagina: `keepOldInstance: true` (campo tipizzato della pagina).

**Al merge**: **breaking di comportamento**. Chi azzerava a mano lo stato al cambio di `pageContent()` può togliere quel codice; chi contava sull'istanza riusata (player, animazioni continue) mette `keepOldInstance: true` sulla pagina.

### Primario, link e testi: la tinta del brand prima del bianco

Con superfici vivide (`'tenue'`, `'fusione'`, `colori.sfondo`) la base di un tono può stare dall'altra parte del brand: su Agnese (`muro`, `#8E162B`) il tono chiaro ha una base scura, e il primario, cercato solo verso il più scuro, ripiegava sul bianco. Siccome il bottone primario del tono scuro parte da lì, anche lui era bianco, cioè del colore del testo. Ora primario, link, testo secondario e secondario derivato provano la stessa tinta nel verso opposto prima di ripiegare su nero o bianco: su Agnese il bottone diventa `#ffa2a7`, zero ripieghi invece di 4. Cambiano solo le palette che prima ripiegavano.

**Al merge**: nessuno. Chi aveva forzato a mano il colore del bottone primario su un tema vivido può toglierlo.

### Superfici che si staccano per luce, e un nome di serie alle foto ingrandibili

Emersi dalla revisione di Agnese (preset `muro`, brand `#8E162B`), dove le card uscivano più accese della pagina (`#A60015` su `#900E29`).

- **Superfici**: con `colori.superfici` `'fusione'`, `'tenue'` e `'tenue-flottante'` le superfici (card, hover, muted, tertiary) non sono più più sature della base: si staccano per luminosità, verso il lato opposto al testo, e il contrasto del testo sopra cresce invece di calare. Meno ripieghi su nero/bianco in quasi tutte le combinazioni provate, nessuna in più; `'foglio'` e `'distinte'` restano identici.
- **Lightbox**: un'immagine ingrandibile senza `alt` riceve un nome accessibile di serie ("Ingrandisci immagine", chiave `lightboxIngrandisci`, sovrascrivibile in `addon.<lang>.json`) invece di un bottone senza nome (WCAG 4.1.2, segnalato da Pa11y). In dev un avviso in console, una volta, ricorda che non è una descrizione.

**Al merge**: nessuno. Chi aveva corretto a mano lo sfondo delle card (es. `.landing-card { background: … }`) può toglierlo; resta consigliato dare alle foto una descrizione vera.

### Modali: cambio pagina, focus e chiusura durante l'apertura

Emersi provando le modali di Agnese (libreria immagini, selettore foto) su casi reali.

- **La modale si chiude a `NavigationEnd`, non più a `NavigationStart`**: il guard delle modifiche non salvate può ancora annullare la navigazione, e ora chiede dentro la modale aperta. Prima la modale spariva subito, e con "Annulla" il suo contenuto era già perso.
- **Chiusura durante l'apertura**: Bootstrap ignora `hide()` finché la modale non ha finito di aprirsi; un cambio pagina (o `close()`) in quella finestra la lasciava aperta sulla pagina nuova, senza più modo di chiuderla. Ora si chiude appena aperta.
- **`initialFocus: 'none'`**: a fine apertura Bootstrap sposta il focus sulla modale, togliendolo al contenuto; ora torna dove il contenuto l'aveva messo, o sul suo `[autofocus]` se ci aveva provato a modale ancora nascosta.
- **Focus dopo un popup SweetAlert in una modale**: se alla chiusura il focus da restituire manca (dopo un clic resta su `<body>`), torna alla modale, così Escape la chiude ancora.

**Al merge**: nessuno. Chi usa `initialFocus: 'none'` può mettere `autofocus` sull'elemento che deve ricevere il focus.

### Muro senza ombre fra le barre, SweetAlert dentro le modali, ciclo di import in dev

- **Navbar e footer senza ombra su `navbar.superficie: 'body'`**: nuovi token `--shadowNavbar`/`--shadowFooter` (da `elevazione`), `none` quando le barre stanno sulla superficie della pagina — su Muro navbar, contenuto e footer sono un'unica superficie. `--shadowBarDown`/`--shadowBarUp` restano per le fasce sopra il contenuto (cookie, offline).
- **SweetAlert dentro una modale Bootstrap**: `confirm`/`choose`/`toast`/… chiamati da un contenuto di `notify.modal` montano il popup dentro la modale aperta (`target`), così il focus trap di Bootstrap non gli strappa il focus. Escape su un toast chiude solo il toast; chiuso, il toast ridà il focus a dove era prima.
- **Durata delle modali da `movimento`**: fade e ingresso di `.modal`/`.modal-backdrop` seguono `--movimentoPannello` (con `fermo` aprono e chiudono subito); `prefers-reduced-motion` resta di Bootstrap. Il lightbox perde la sua animazione d'ingresso: usa quella della modale.
- **`FooterField` in `footer-field.ts`** (modulo foglia, riesportato da `footer-content.ts`): `legal-pages.ts` lo legge al caricamento e, dentro il ciclo `footer-content → icon → appearance.service → site.ts → siteBuilder → legal-pages`, nel dev server SSR di Vite lo trovava `undefined` (ogni pagina in 500). `circular-deps.mjs` ora simula il caricamento anche partendo da ogni modulo, non solo da `main.ts`/`main.server.ts`: questo ciclo lo avrebbe segnalato.

**Al merge**: nessuno. Chi importa `FooterField` da `footer-content` continua a funzionare.

### Primitive che i figli riscrivevano: dialog, modifiche non salvate, tempo relativo, meno movimento, mappe, sollevamento, lingua della voce

Ricognizione sui tre progetti derivati: dieci cose che ciascuno aveva riscritto per sé (spesso due volte nello stesso progetto) perché l'Engine non le esponeva. Ora le espone, e i figli le delegano.

- **`NotificationService.modal(componente | ng-template, { returnFocusTo, inputs, canClose, escape, ariaLabel, dialogClass, bare, initialFocus })`**: modale che ospita un componente, sulla Modal di Bootstrap (focus trap, Escape, click fuori, scroll bloccato, accessibilità della libreria), montata sul `body`. `canClose` la tiene aperta se l'utente annulla; `afterClosed` risolve alla chiusura, anche per cambio pagina. Sta in `NotificationService` perché tutto ciò che è dialogico passa da lì senza che il chiamante sappia la libreria: SweetAlert mostra un solo popup alla volta, quindi un contenuto che a sua volta chiama `confirm` o `toast` va in una modale Bootstrap. `ImageLightboxService` ora ci si appoggia; `Overlay.create()` scritto a mano non serve più a nessuno.
- **`LeaveGuardService`** (nuovo, `core/engine/services/leave-guard.service.ts`) + **`leaveGuard`** (`canDeactivate` su ogni rotta foglia, in `routing.ts`): un editor si registra con `{ dirty, confirm }` e qualunque navigazione che lascia la pagina — link della navbar compresi, irraggiungibili da un guard di Dominio — e la chiusura della scheda (`beforeunload`) chiedono prima cosa fare. Senza registrati non costa nulla.
- **`LocaleFormatter.relativeTime(data, now?)`**: "2 ore fa" / "ieri" / "in 3 giorni" / "adesso" da `Intl.RelativeTimeFormat` nel locale corrente, invece delle stringhe italiane a mano.
- **`injectPrefersReducedMotion()`** (`breakpoints.ts`): la preferenza "meno movimento" come signal aggiornato al cambio, `false` in SSR — per chi anima in JS; per il CSS resta la media query.
- **`ContactUrl.maps(query)`**: ricerca Google Maps di un indirizzo, stesso formato che ogni figlio ricopiava.
- **`.lift-on-hover`** (`_utilities.scss`): sollevamento di una card/tile cliccabile — focus-visible sempre, hover solo con puntatore (`hover: hover`, niente stato "incollato" su touch), fermo con "meno movimento", ombra e durata dal design system. Sostituisce sette copie di `:hover { transform: translateY(...) }` nei figli.
- **`SpeechService.speak(text, { lang })`** e input `lang` su `app-speech-action`: un testo in lingua straniera si legge con la sua voce (`es-ES`), senza un servizio TTS parallelo nel progetto.
- **`detectSocialKey`** esportata da `social-link.component.ts`: chi riconosce una piattaforma da un URL usa i pattern dell'Engine, non una copia. **Spreaker** in `SOCIAL_MAP` (`fa-podcast`, giallo del logo).
- Pagina d'errore: via dallo switch i casi 401/403/404 che mappavano su se stessi (la coppia `errore{codice}Titolo/Descrizione` di default è già quella); restano solo offline e 502/503/504, gli unici che deviano dallo schema.

**Al merge**: additivo. `ImageLightboxOverlayComponent` non ha più `focusClose()`/`closeBtn`/`cdkTrapFocus` (focus e trap li dà la modale): solo chi lo montava da sé, fuori da `ImageLightboxService`, deve adeguarsi. Chi ospita un componente in una modale con `notify.modal` toglie `role="dialog"`/`aria-modal`/`cdkTrapFocus` dal proprio markup: li porta la modale.

### Navbar: aggancio sticky con soglia, chiusura di dropdown/menu condivisa, menu mobile `inert`

La navbar `fissa` restava `position: fixed` anche quando cresceva (zoom alto, più righe): sempre sopra il contenuto, arrivando a coprirlo — un problema di leggibilità (WCAG 1.4.10 reflow, 2.4.11 focus non ostruito), non solo estetico. La chiusura di dropdown e menu mobile duplicava inoltre lo stesso listener (`document:click`/`document:keydown.escape`) in più componenti, senza gestire la sovrapposizione: un dropdown aperto dentro il menu mobile, Escape doveva chiudere solo lui, non tutto insieme.

- **Sticky con soglia**: `navbar.fissa` (nome invariato) usa ora `position: sticky`, non più `fixed-top`; oltre `MAX_STICKY_VIEWPORT_SHARE` (20% dell'altezza visibile) la barra torna nel flusso invece di continuare a coprire il contenuto sottostante.
- **`injectDismiss`** (nuovo, `core/engine/dismiss.ts`): pila di pannelli per `Document`, un solo listener `keydown`/`click` condiviso invece di uno per componente. Escape chiude solo il pannello più in cima alla pila — un dropdown dentro il menu mobile si chiude da solo, il menu resta aperto — e ridà il focus al trigger (`preventScroll`, con uno `scrollIntoView` solo se il trigger è davvero fuori schermo). Sostituisce i listener scritti a mano in navbar e nel campanello notifiche.
- **`NavMenuState`** (nuovo, provider component-scoped su `NavbarComponent`): un contatore che richiude gli accordion `nav-submenu` annidati quando la navbar chiude tutto; consumato con `{ optional: true }`, un submenu fuori da una navbar continua a funzionare da solo.
- Il menu mobile aperto rende `inert` i fratelli dello shell (contenuto pagina, footer) e sposta il focus sulla prima voce: prima il focus restava raggiungibile dietro l'overlay.
- `<header>` semantico introdotto attorno a `<nav>`. L'overflow "Altro" ora sottrae il padding reale di `.shell-line` invece di un valore stimato.

**Al merge**: nessuno, `navbar.fissa` ha lo stesso nome e lo stesso significato di prima.

### Nuovi componenti di stato: caricamento, vuoto, avanzamento pagina, offline

Quattro situazioni ricorrenti (un'azione in corso, una lista vuota, una navigazione lenta, la rete che cade) avevano ciascuna un markup scritto a mano in ogni punto che le incontrava — o, per la navigazione lenta, nessun segnale affatto: con `contentLoader` risolto prima del cambio pagina, un clic su una rotta con un'API lenta non dava alcun feedback finché la nuova pagina non appariva di colpo.

- **`BusyIconComponent`** (`core/engine/components/busy-icon/`): stesso box fisso per il glifo e lo spinner (`[busy]`), evita il riflusso quando i due si alternano. Riusato dagli otto componenti azione (copy/share/speech/download/print/pdf/like) più login-form e upload-form, al posto di un `@if(loading){spinner}@else{icona}` ripetuto in ognuno.
- **`EmptyStateComponent`** (`core/engine/components/empty-state/`): icona+titolo+testo+azione proiettata, `role="status"`, variante compatta per contesti stretti (es. dentro un dropdown) — applica la regola "mai un'area bianca" già in AGENTS.md al caso, prima scoperto, della lista vuota.
- **`NavProgressComponent`** (nuovo, montato in `app.component.html`): barra di avanzamento sottile durante la navigazione, soglia 150ms (una navigazione più rapida non la mostra, niente flicker), `aria-busy` su `<main>`, rispetta `prefers-reduced-motion`, gestisce `NavigationCancel`/`NavigationError`.
- **`OfflineBannerComponent`** (nuovo, montato in `app.component.html`): fascia "Sei offline"/"Connessione ripristinata" dagli eventi browser `online`/`offline`, sempre presente nel DOM con `role="status"` (l'annuncio allo screen reader non dipende dal momento in cui compare), icona+testo — mai il solo colore (WCAG 1.4.1). Scrive `--bottomBarOffset` per non far finire back-to-top e il pulsante di riapertura cookie sotto la fascia.
- Offline (l'utente non ha rete) e backend irraggiungibile (voce sotto sulla pagina di errore) restano distinti: l'interceptor HTTP non mostra più una modale ridondante quando uno dei due lo dice già da sé.

**Al merge**: additivo, nessuna azione richiesta.

### Pagina di errore: offline, servizio non disponibile, e un "Riprova" vero

La pagina d'errore era generica (un solo messaggio per qualunque codice) e non distingueva "non c'è rete" da "il backend è giù": due situazioni con causa e rimedio diversi meritano un testo diverso, e la seconda un modo per ritentare senza ricaricare la pagina intera a mano.

- `ErrorComponent` (`pages/error/`) distingue ora `offline` (status 0, `navigator.onLine === false`) da `502`/`503`/`504` ("servizio non disponibile", stesso messaggio per i tre: per l'utente è un caso solo, non "gateway non valido" — coerente con `overrideKeysFor` dell'interceptor). Bottone "Riprova" che rilancia il resolver della rotta originale, letta da un query param `retry` validato (deve iniziare per `/`, non `//`: niente redirect fuori sito via query param manomesso).
- La lingua della rotta d'errore (che non è per-lingua, quindi senza `route.data.lang`) si deduce dal primo segmento dell'URL.
- Nuove chiavi i18n `erroreOffline*`/`erroreIrraggiungibile*`/`erroreServizio*`/`riprovaAzione` in `basic.*.json`.
- **`SsrBackendUnconfiguredError`** (nuova sottoclasse di `ApiError`, `base-api.service.ts`): un SSR senza `BACKEND_ORIGIN` configurato (CI, `ng serve` senza backend) lanciava un `ApiError(0, ...)` indistinguibile da un vero errore di rete — i resolver lo trattavano come "servizio non disponibile" e redirigevano a `/error/offline` anche quando non c'era nessun problema di disponibilità reale, solo un ambiente senza backend. Ora è un caso a parte, escluso esplicitamente da `content.resolver.ts`.
- **`proxy.gateway-error.cjs`** (nuovo, dev): con backend spento o lento, il proxy di `ng serve` rispondeva 500 generico di Vite; ora risponde 502/504 con lo stesso schema del proxy SSR di produzione — la pagina d'errore vista in sviluppo è la stessa vista dall'utente reale.

**Al merge**: nessuno.

### Scadenza della sessione: un avviso, non un silenzio

`TokenService` scartava il token scaduto senza dirlo a nessuno: una pagina `requiresAuth` restava con contenuto vecchio in vista finché l'utente non ci cliccava sopra e scopriva il redirect al login.

- **`SessionExpiryNoticeService`** (nuovo, attivato una volta nell'app initializer): un toast 2 minuti prima della scadenza (nessun avviso se la vita residua è già sotto quella soglia: un token di sviluppo breve, o una sessione ripristinata all'ultimo, non lo mostra), un secondo toast alla scadenza effettiva con lo stesso redirect al login già usato dal guard (`returnPageType`/`reason: 'auth'`), così il login riporta alla pagina di partenza. Un logout volontario (token tolto prima della scadenza) non genera nulla.
- Nuove chiavi `sessioneScadeTraAvviso`/`sessioneScadutaAvviso`.

**Al merge**: additivo.

### Form: errore visibile solo dopo il tocco, segnaposto per un'immagine rotta

- **`FieldErrorDirective`** (nuova, `[appFieldError]`): collega `.is-invalid`/`aria-invalid`/`aria-describedby` allo stato reale del controllo (`NgControl`), visibile solo quando il campo è stato toccato o il form inviato (WCAG 3.3.1/4.1.2) — prima ogni form gestiva `[class.is-invalid]` a mano, con lo stesso rischio di mostrare un errore su un campo appena apparso. `login-form.component.html` adottata come primo consumer.
- **`ImgFallbackDirective`** (nuova, `img[appImgFallback]`): su un `<img src>` diretto, un fallimento di carico mostra un segnaposto (SVG inline, `data:` — non può fallire a sua volta) invece dell'icona rotta del browser; niente segnaposto su un'immagine decorativa (`alt=""`), stessa regola di `AssetDirective`.
- `UploadFormComponent`: lista dei file scelti (nome+peso, scrollabile oltre 6), errore di campo distinto da errore di form, dropzone ora un `<label>` (click, tastiera, drag: WCAG 2.5.7, tre vie di attivazione).
- `LinkBadgeComponent`: `target="_blank"` ora solo per un vero link `http(s)` — prima ogni badge apriva in nuova scheda anche per `mailto:`/`tel:`, falso ("si apre in una nuova scheda" non era vero per quei link).

**Al merge**: additivo.

### Icone social: pastiglie fedeli alle linee guida dei brand

Ogni pastiglia social era monocolore (sfondo = colore brand, glifo bianco o nero per contrasto): per diversi brand è visivamente sbagliato rispetto alle linee guida ufficiali (es. il sorriso di Amazon non va su arancio pieno, la "G" di Google è vietata in un colore diverso dall'originale).

- `SOCIAL_MAP` (`social-link.component.ts`) passa da `{icon, color}` a `{icon, color, fg, mode, image}`, con la fonte (e la data di verifica) annotata voce per voce. `mode: 'disc'` per i loghi già "disco col marchio ritagliato" (Telegram, Spotify, GitHub, Skype: in `glyph` risulterebbero in negativo); `image` per un logo che va sempre a colori (Google). `IconComponent`/`LinkBadgeComponent` guadagnano `mode`/`image` (additivi) per propagare la stessa composizione.
- Nuova `brandColors()` esportata, riusata da `whatsapp-contact`/`telegram-contact` per non duplicare i colori brand.
- **Fix**: `IconComponent` e `LinkBadgeComponent` calcolavano ciascuno per sé "quale testo è leggibile su questo sfondo", con due regex diverse — quella di `LinkBadgeComponent` accettava solo l'hex a 6 cifre, non a 3, fallendo in silenzio (nessun calcolo di contrasto) su un colore corto. Unificato in `readableForegroundColor` (esportata da `icon.component.ts`), usata da entrambi.

**Al merge**: additivo, nessun rename di input esistenti.

### Tema: densità regolabile, ombra delle barre agganciate, contrasto rinforzato

- **Nuovo asse `densita`** (`'compatta' | 'normale' | 'ariosa'`, default `'normale'`, gruppo `aspetto` del design system): governa il respiro di `<main>`, `.content-panel`, `.shell-line` — prima fisso.
- **`elevazione` estesa** con `ombraBarraGiu`/`ombraBarraSu` (→ `--shadowBarDown`/`--shadowBarUp`): le barre agganciate a un bordo (navbar sotto, footer/fasce in fondo sopra) derivano l'ombra dallo stesso asse delle superfici sollevate, non più un valore fisso.
- **Contrasto**: `--bs-form-invalid-color`/`--bs-form-valid-color` mappati sull'emphasis (il pieno danger/success scende sotto 4.5:1 come testo); nuove regole `forced-colors: active` per bordi/contorni dove badge/FAB/superfici elevate perdono il confine quando Windows high-contrast azzera sfondi e ombre; gating `(hover: hover)` su `.fab:hover`/`.shake-on-hover`/`.zoom-on-hover` per non lasciare lo stato hover "incollato" su touch.
- **Fallback font metric-matched** (CLS): `@font-face` locale con `ascent/descent/line-gap-override`/`size-adjust` calcolati dai font reali installati, `null` (nessun fallback scritto) se non calcolabile — comportamento invariato in quel caso.
- Token derivati direttamente da Bootstrap (`--space-*`, `--fs-sm`, `--z-navbar`/`--z-cookie-banner`/`--z-mobile-nav-overlay`) invece di essere ricopiati a mano in `_tokens.scss`: elimina un rischio di divergenza reale, non solo teorico.
- Preload della faccia regolare del font principale (`<link rel="preload" as="font">`, generato/rigenerato a ogni build): anticipa il FOUT di `font-display: swap`.
- **Fix**: il fallback CSS di `box-shadow` sul dropdown navbar (`var(--shadowElevated, ...)`) non corrispondeva più al default effettivo — si vedeva solo se il custom property fosse mancato.
- **Fix**: `--larghezzaColonne` (rientro del pannello contenuti) si derivava con una regex sulla stringa di classi Bootstrap (`offset-lg-N`), con fallback silenzioso a `0` se il pattern non avesse combaciato — in contrasto con la regola "una chiave sbagliata ferma il build" applicata altrove nello stesso file. Sostituito con un campo esplicito, `CONTENT_WIDTH_OFFSET_LG`.

**Al merge**: additivo.

### Piccole correzioni

- **Footer, doppio rimpicciolimento**: la riga "small print" (copyright + tagline) fissava `--fs-xs` (12px) sul contenitore E portava anche la classe Bootstrap `small` (0.875em, relativa) sui singoli paragrafi — le due si moltiplicavano a 10.5px. Tolto il `small` ridondante.
- **Falso allarme i18n**: `ShellNavService` calcola il testo di default del footer chiamando `translate()` prima che `setInitialLanguage()` carichi il primo catalogo (ordine dell'app initializer) — ogni chiave, in quell'istante, risultava "non trovata" e finiva loggata come tale a ogni avvio. `TranslateService.translate()` non avvisa più se il catalogo è ancora vuoto, solo se una chiave manca da un catalogo davvero caricato.
- **API deprecata**: `api-error.interceptor.ts` usava `router.getCurrentNavigation()`, deprecato dalla 20.2 (il repo è su Angular 21.2) in favore del signal `currentNavigation` — stessa identica semantica (non-null durante la navigazione, null da idle).

**Al merge**: nessuno.

### Audit dell'Engine intero: API key sempre richiesta, DoS a basso costo chiusi, cookie di terzi, deploy e release

Correzioni da una revisione completa (backend, server SSR, runtime Angular, scaffold), eseguita e non solo letta. Nessuna funzione nuova.

**Backend**
- **`RequireLogin` esige davvero API key e JWT**: la policy richiede il claim `ApiKeyValidated` di `ApiKeyHandler`; prima un Bearer da solo passava su upload, delete e `/me/data` (ASP.NET fonde i principal e "autenticato" valeva con uno dei due schemi). Senza `X-Api-Key` ora 403.
- **`BehindProxy` fida anche loopback**: nginx sulla stessa macchina (`127.0.0.1`) non finiva nelle reti fidate e il rate limiter metteva tutti i visitatori in un bucket solo.
- **`?webopt=true` con tetto di concorrenza** (una decodifica per core): il limite sui megapixel proteggeva la singola richiesta, non la somma; quattro richieste parallele su un PNG da 36 MP portavano il processo a 900 MB.
- **Segnalazioni d'errore su coda propria** (`ErrorReportQueue` + `ErrorReportDispatcher`, 256 voci, 4 invii paralleli, drop della più vecchia): prima condividevano l'unico worker seriale con import, consegne ed email, e un webhook lento più tre `ui-fault` ritardavano tutto di quindici secondi. Payload dal browser troncato (`message` 1000, `exceptionType` 200) e `path` accettato solo relativo.
- **Blob**: estensione dell'upload validata (1–16 alfanumerici, altrimenti 400: prima una da 300 caratteri dava un 500 col path assoluto nel report); `PUT` su slug inesistente → 404 (prima creava un blob nuovo con 200); copia interrotta → file parziale rimosso. Header di sicurezza applicati anche ai 429 (il blocco sta ora prima del rate limiter); CORS ammette `X-Connection-Id`.
- **Pacchetti**: EF Core Sqlite/Design 9.0.20 (la 9.0.9 portava `SQLitePCLRaw` con avviso High), JwtBearer 9.0.20, SkiaSharp 3.119.4. `dotnet list package --vulnerable` pulito.

**Server SSR**
- `/cdn-cgi/asset`: l'`id` entra nel nome del file di cache solo se innocuo, altrimenti il suo hash (come og-preview), più guardia che il file resti in `cacheDir`; `id` non stringa → 400. La mappa degli asset è senza prototipo (`constructor`/`__proto__` davano 500).
- Proxy `/api`: se il backend cade a header già inviati la risposta al client viene chiusa (prima restava appesa fino al suo timeout); gli stream SSE non subiscono `PROXY_TIMEOUT_MS`, che è un timeout di inattività.
- L'host canonico di `FRONTEND_BASE_URL` entra sempre in `allowedHosts`: con `www.` nel base URL e `frontend.hostname` senza, ogni richiesta finiva 301 → 421.
- `TRUST_PROXY` interpretato (`true`/`false`, numero, lista): la stringa `true` faceva lanciare Express all'avvio, con exit code 0.
- og:image: il fallback sulla favicon esce `no-store` (prima `immutable` per un anno: un errore transitorio faceva cachare ai crawler la favicon come anteprima).
- `@angular/*` 21.2.24 (`platform-server` 21.2.20 aveva un avviso High: XSS in SSR e SSRF). `npm audit` pulito.

**Runtime Angular**
- `NotificationService` passa titoli e messaggi a SweetAlert2 come testo (`titleText`/`text`), non come HTML: un `message` di notifica o un `detail` del backend non può più iniettare markup nei toast e nelle modali.
- Cookie di terza parte (`provider` valorizzato): nome fisico = nome reale (`_ga`), non `analytics__ga`; la Cookie Policy elencava un cookie inesistente e la revoca cancellava quello sbagliato. La cancellazione prova anche i `Domain` del sito e dei suoi genitori (best-effort: il gate resta non caricare l'SDK prima del consenso).
- Un 401 su una chiamata con `Authorization` cancella il token nel client: dopo la revoca lato server (`DELETE /me/data`, logout con effetto sul server) navbar e guard non restano convinti di una sessione che non c'è più.
- `requiresAuth` su una pagina contenitore vale per i figli (SSR spento, fuori sitemap, noindex): prima il guard c'era ma i figli restavano server-rendered e indicizzabili.
- Upload: l'`<input type="file">` è `visually-hidden`, non `d-none`: raggiungibile da tastiera. Meta `robots` di una pagina indicizzabile ripristinato al valore di `index.html` invece di rimosso.
- `notify.interact` tolto dal README: non esiste. `core/services/cookie-registry.ts` e `pages/error/error.component.ts` aggiunti ai file a contratto fisso: l'Engine li importa per path.

**Scaffold, deploy, release**
- I guard del deploy rifiutano i segnaposto dell'example (`INCOLLA-QUI-…` in API key, `SecretKey`, `Mail.Password`; `frontend.hostname` `miodominio.it`/`example.com`): la API key dell'example è lunga 34 caratteri e passava il minimo di 32. La chiave troppo corta non viene più stampata nel messaggio. Un `security-headers.override.json` che è una directory (bind mount su file assente) ferma il deploy.
- Il bundle di release porta anche `security-headers.override.json`, `scripts/backup.sh` e `hosting-info.example.json`; la release parte solo se «Controlli Automatici di Tutto» è verde sul commit del tag (`actions: read`).
- `docker compose up --build -d` "a mano" non è mai stato equivalente a `deploy.sh` (il compose non fonde il `.local`): QUICKSTART e DOCKER_README lo dicono.
- `identity.json` demo neutra (Esempio S.r.l., `info@esempio.it`) al posto del testo volgare, e il pre-lancio avvisa finché è quella.
- `.gitattributes merge=ours` funziona solo con `git config merge.ours.driver true`: lo imposta `setup.mjs` e lo dice QUICKSTART. `setup.mjs` non si auto-cancella più (ogni merge dal template che lo toccava andava in conflitto modify/delete) ed è idempotente: a eject fatto non fa nulla.
- La sezione «Template vivo» (nascita, merge, chi possiede cosa, contratto fisso) è in AGENTS.md, che nel figlio resta; il README, che l'eject toglie, rimanda lì. `i18n-check` descritto per quel che fa (simmetria fra lingue).

**Al merge**: un client che chiamava gli endpoint protetti col solo Bearer deve mandare anche `X-Api-Key` (il frontend del template lo fa già via proxy). Chi ha `TRUST_PROXY=true` in ambiente ora ottiene il booleano. Un figlio con `setup.mjs` già cancellato dall'eject lo riprende dal template al merge (modify/delete: `git checkout template/main -- setup.mjs`), e da lì il conflitto non si ripresenta. Chi aveva registrato cookie di terza parte con `provider` vede il nome reale in Cookie Policy. `IErrorReportingService` non cambia; chi accodava segnalazioni proprie su `BackgroundQueue` può passare a `ErrorReportQueue`.

### Revisione del tema compilato e della conformità legale: revoca della sessione, fatti legali ridotti, palette degenerata, `.local` generato in sviluppo

Correzioni alle criticità emerse rivedendo la release precedente. Nessuna nuova funzione: chiusure di ciò che era promesso a metà.

- **`DELETE /me/data` revoca la sessione** (`Engine/Security/SessionRevocation.cs`). Prima il JWT restava valido fino a scadenza e il CHANGELOG delegava al client lo scarto del token: un upload con il vecchio token registrava di nuovo l'id reale. Ora, dopo `EraseAsync`, ogni token della stessa sessione (claim `session`) emesso prima (claim `loginTime`, scritto da `AuthService`) è respinto con `401` dal middleware JWT (`JwtBearerEvents.OnTokenValidated`). Interfaccia `ISessionRevocation`, default `MemorySessionRevocation` registrato con `TryAddSingleton` (`IMemoryCache`, una voce per la durata di un token, `Security.Token.ExpirationSeconds`): vive nel backend, quindi vale con frontend su un altro server e dietro reverse proxy; un riavvio lo perde e due istanze del backend non si vedono, lì un progetto registra la propria implementazione in `Program.cs`, come per `IIdentityStore`. Il payload di sessione deve restare deterministico per utente: è già il contratto (solo dati identificativi) e ora è anche la chiave della revoca.
- **`GET /me/data` esporta anche lo storico**: `{ "data": { "upload": [...], "storico": [{ "slug", "caricato", "caricatoIl", "cancellatoIl", "cancellato" }] } }`. Prima solo gli slug ancora presenti, mentre la `DELETE` anonimizzava anche chi aveva caricato e cancellato cosa e quando: ciò che si considera dato personale da cancellare si deve poter esportare (art. 15). Nuovo `BlobOwnershipRegistry.GetHistoryAsync` e record `BlobHistoryEntry`.
- **Fatti legali ridotti a ciò che l'informativa scrive** (`LegalFacts`, `computeLegalFacts`): `/internal/legal-facts` e il `TransferState` di ogni pagina rispondevano con `limiteRichieste.attivo` (cioè "il rate limiting è spento", che il testo non dice mai), la finestra dei login anche a login spento e i campi dei log applicativi che il testo non usa. Ora `limiteRichiesteSecondi` è un solo numero (la finestra più lunga, quella dei login solo col login acceso) o `null` se spento, e dei log applicativi restano tipo e conservazione. `renderNavigationData(facts, t, lang)` perde il parametro `loginAttivo` (già deciso lato server). Corretta anche la frase "IP reso anonimo": ora vale se lo è in ogni log che l'IP lo salva, non in ogni log.
- **Palette degenerata ferma il build** (`paletteDegenerata` in `scripts/build/theme-scss.ts`, usata da `generate:statics`): con superfici `fusione` (o `sfondo`/`vividezza` alti) e un brand a luminanza media le cinque superfici collassavano su un colore solo e testo, link e fill del primario finivano tutti sul bianco o sul nero, con una ventina di `console.warn` e nessun errore. Ora il build si ferma con un errore che nomina brand e superfici; i ripieghi di contrasto residui escono in una riga aggregata invece che uno per token. `site.colorTema` è validato prima di calcolare la palette (prima un valore non esadecimale produceva `#NaNNaNNaN` in `_theme.scss` e un errore Sass senza spiegazione). Testo del CHANGELOG precedente e del README corretto: 4.8:1 è l'obiettivo, 4.5:1 (AA) la garanzia nei ripieghi.
- **`npm test` a mano** ha il pre-hook `pretest` (`generate:statics`): su un checkout pulito mancava `generated/_theme.scss` e Sass falliva.
- **`global-settings.local.json` generato da sé in sviluppo**: su un clone fresco `cd backend && dotnet run` si fermava, perché il template ha `Features.PublicLogin` acceso per la demo e senza `SecretKey` il login non parte; il proxy del dev server, a sua volta, vuole la API key. Ora, nella copia di sviluppo del repository (file base nella root, non nel container), il primo che parte fra `generate:statics` (`scripts/config/local-settings.ts`) e il backend in Development (`Engine/LocalSettingsFile.cs`) scrive il file con le stesse chiavi generate di `setup.mjs`, e l'altro lo trova. In Docker e negli altri ambienti niente cambia: il file non si crea e un login acceso senza `SecretKey` ferma l'avvio come prima.
- `global-settings.types.ts` rigenerato dallo schema (solo il commento di `SecretKey`, la CI lo segnalava).

**Al merge**: `AppPersonalDataStore.ExportAsync` e `BlobOwnershipRegistry` (Dominio) cambiano nel template: chi li ha personalizzati riprende `GetHistoryAsync` e la chiave `storico` se vuole l'export completo, altrimenti tiene i suoi. Codice di progetto che leggeva `LegalFacts.limiteRichieste` o chiamava `renderNavigationData` con quattro argomenti si adegua. Un design system che oggi produce la raffica di avvisi sulla palette ora ferma `generate:statics`: cambia brand o superfici come dice il messaggio.

### Tema compilato in build: Bootstrap da sorgente, contrasto garantito per tono

Prima i colori arrivavano a runtime: `AppearanceService.buildThemeStyleTag()` iniettava un `<style id="theme-init">` con le variabili dei due toni e l'Engine ridichiarava a mano parte delle variabili di Bootstrap (bottoni, hover, subtle). Ora il tema è compilato in build e a runtime non si scrive CSS di colore.

- `npm run generate:statics` (pre-hook di `start`, `start:docker`, `dev`, `build` e ora anche `watch`) calcola la palette da `site.colorTema` e dal design system attivo e scrive `src/styles/engine/generated/_theme.scss` (solo dati Sass, gitignored). `src/styles/engine/bootstrap.scss` compila Bootstrap 5.3 da sorgente con quei valori; `angular.json` carica quel file al posto di `bootstrap.min.css`.
- L'Engine calcola solo gli input che Bootstrap si aspetta già validi (primary, link, testo, titoli, superfici, bordo, navbar), tarati WCAG sulle superfici reali; Bootstrap deriva il resto (subtle/emphasis, hover/active dei bottoni, testo sopra i fill con `color-contrast`, focus, stati attivi).
- Una chiave mancante in `_theme.scss` ferma Sass con un errore esplicito (`lib.required`), mai un ripiego sul blu di Bootstrap; se il file manca del tutto, l'errore indica `npm run generate:statics`.
- Il tono è solo l'attributo `data-bs-theme` (su `<html>` e sul pannello, da `tono.pannello`). I token sono emessi dentro `[data-bs-theme="light"]`/`[data-bs-theme="dark"]`: un sottoalbero col proprio tono (pannello chiaro in pagina scura) riceve i suoi valori, compresi focus ring, immagini di checkbox/radio/switch e cursore del range. Gli overlay CDK (menu contestuale, lightbox) prendono il tono della pagina, non quello del pannello.
- `bootstrap` fissato a `~5.3.3` (era `^5.3.3`): la compilazione da sorgente dipende dai nomi interni di Bootstrap.
- CI: `generate:statics` gira prima di lint, tipi e test; `tsc-check.sh` e `theme-check.sh` lo lanciano da sé.
- **Garanzie di contrasto (WCAG 2.1)**:
  - testo, titoli, link, testo secondario e `--colorPrimaryFg` (≥4.8:1) tarati su tutte e cinque le superfici del tono (base, card, surface-hover, muted, subtle/tertiary); bordo della superficie ≥3:1. Con superfici così vivide che nessun colore reggerebbe su tutte, lo scarto fra le superfici si riduce fino a farle coincidere;
  - `*-text-emphasis` di ogni colore di tema regge 4.5:1 sul proprio subtle e su tutte le superfici (ripiego su nero o bianco; se neanche quello basta, `@warn` in build con colore e tono);
  - polarità reale per tono: con superfici vivide il tono "scuro" di un brand chiaro ha fondo chiaro e usa le derivazioni per fondo chiaro, compresi bordo traslucido (cornice del pannello, dropdown, modali) e hover dei link;
  - testo navbar ≥4.5:1 sullo sfondo navbar; il bordo navbar è decorativo;
  - success/info/warning/danger come testo usano la variante emphasis (`.text-info` sul bianco faceva 1.6:1); i bordi `.border-success/-info/-warning/-danger` restano il colore pieno;
  - stampa: testo, titoli, pannello e card neri su bianco con qualunque tono a schermo, link compresi;
  - skip-link: `--colorPrimaryText` su `--colorPrimary`.
- `--colorInfo`/`--colorInfoText` sempre emessi: l'`info` di `colori.palette` se c'è, altrimenti quello di Bootstrap.
- `AppearanceService`: `colorTemaText()`/`colorPrimaryText()`/`colorSecondaryText()` coincidono con le variabili CSS omonime (tono chiaro); nuovi statici `getFillTextColor` (stesso algoritmo di `color-contrast()` di Bootstrap) e `computePaletteCached`; nuovo `siteOverrides(cfg)`, unica fonte degli override del design system per client, SSR, og:image e build.

Nomi CSS e API cambiati:

| Prima | Ora |
|---|---|
| `--color<Nome>Lt` / `--color<Nome>Dk` | `--color<Nome>`, valorizzato dentro `[data-bs-theme]` |
| `--colorPrimaryRgb`, `--colorSecondaryRgb` | `--bs-primary-rgb`, `--bs-secondary-rgb` |
| `--colorHeadingRgb` | `--bs-emphasis-color-rgb` |
| `--colorSurfaceTextRgb*` | `--bs-body-color-rgb` |
| `--colorLinkRgb*` | `--bs-link-color-rgb` |
| `--colorPrimaryFgRgb` | `--colorPrimaryFg` o `.text-primary` |
| `--colorPrimaryBgSubtle` / `--colorPrimaryBorderSubtle` / `--colorPrimaryTextEmphasis` (idem Secondary) | `--bs-primary-bg-subtle` / `--bs-primary-border-subtle` / `--bs-primary-text-emphasis` (idem secondary) |
| `--hoverBg`, `--hoverBorder`, `--activeBg`, `--activeBorder` | nessuno: hover e active li compila Bootstrap |
| `--bs-btn-*` ridichiarate a mano | classi Bootstrap (`.btn-primary`, `.btn-outline-*`…) |
| `.panel-light`/`.panel-dark` fissano i colori | il pannello prende i colori dal suo `data-bs-theme`; le due classi restano solo come aggancio |
| `--colorLink: currentColor` nel pannello | i link hanno il colore link del tono anche nel pannello |
| attributo `data-theme-tone`, `data-bs-theme` sulla navbar | nessuno: il tono è `data-bs-theme` su `<html>` e sul pannello |
| `AppearanceService.buildThemeStyleTag()`, `<style id="theme-init">`, `hexToRgbTriplet`, `lib.shade` | nessuno |
| `PaletteTokens`: triple RGB, testi sopra i fill, `subtlePrimary/Secondary/Info`, `colorInfoLt/Dk` | `colorInfo` campo unico; il resto lo deriva Bootstrap |

**Al merge**: `ng serve` lanciato a mano richiede prima `npm run generate:statics` (`npm run dev`/`start` lo fanno da sé); cambiare design system o `colorTema` con il server acceso richiede un riavvio. Negli stili di progetto sostituisci i nomi della tabella (cerca `Lt`, `Dk`, `Rgb`, `--hover`, `--active`, `--bs-btn-`, `data-theme-tone`). Ordine dei nomi da usare: classi Bootstrap, poi variabili `--bs-*`, poi i token `--color*` dell'Engine per i ruoli che Bootstrap non ha (`--colorSurface`, `--colorSurfaceHover`, `--colorNavBg/Text/Border`, `--colorTema`/`--colorTemaText`, `--colorPrimaryFg`, `--color<Nome>`/`--color<Nome>Text`). `--tone-<colore>-*` e `--tone-form-*` sono interni.

### Design system a gruppi e configurazione risolta `config.aspetto`

`DesignSystemPreset` passa da una trentina di campi piatti a gruppi per area, e `SiteConfig` perde i campi piatti dell'aspetto: il design system risolto (default compresi) sta in `ContestoSito.config.aspetto` (anche `inject(SITE_CONFIG).aspetto`), con gli stessi gruppi e nomi del preset. Un nome vecchio è un errore di `tsc`, senza messaggio di migrazione.

| Prima (`DesignSystemPreset` e `SiteConfig`) | Ora |
|---|---|
| `forceThemeTone`, `panelSurface` | `tono.forza`, `tono.pannello` |
| `superfici`, `colorBackground` | `colori.superfici`, `colori.sfondo` |
| `colorSecondary`, `colorInfo`, `customPalette` | `colori.palette.secondary`, `colori.palette.info`, altri nomi in `colori.palette` |
| `pageFade: false` | `movimento: 'fermo'` |
| `movimento` (durata) + `pulsazioneAttiva` | `movimento` (`'fermo'`\|`'scatto'`\|`'svelto'`\|`'morbido'`) |
| `showNav`, `fixedTopHeader`, `navSurface`, `showBrandIcon` | `navbar.show`, `navbar.fissa`, `navbar.superficie`, `navbar.icona` |
| `showFooter` | `footer.show` |
| `showBreadcrumb`, `breadcrumbStile`, `breadcrumbMaxItems` | `breadcrumb.show`, `breadcrumb.stile`, `breadcrumb.maxVoci` |
| `backToTopSoglia`, `cookieReopenStile` | `fab.tornaSuSoglia`, `fab.cookie` |
| `contentWidth` | `larghezza` |
| `lightboxBordiArrotondati` | `lightboxArrotondato` |
| `defaultFont`, `addonFonts` | `font.principale`, `font.aggiuntivi` (anche in `resolveFonts({ principale, aggiuntivi })`) |
| `ogImagePlain` | `og.soloSfondo` |
| `ogTextTransform` (riceveva `defaultFont`) | `og.testo` (riceve `font`) |
| `ContestoSito.config.<campo>` (≈30 campi piatti dell'aspetto) | `ContestoSito.config.aspetto.<gruppo>.<campo>` |
| `BreadcrumbComponent` input `forceShow` (tri-stato) | input `show: boolean` (default `false`) |

- **Rimossi senza sostituto**: `colorText`, `separazioneSuperfici`, `mutezzaSecondario`, `hoverIntensity` (hover e active li deriva Bootstrap), `footerIdentita` (i social del footer di serie compaiono se l'identità li ha; per toglierli si compone il footer in `nav.ts`). Da `SiteConfig` spariscono anche `backgroundVividness` e `designSystem`; restano fuori da `aspetto` `colorTema`, `fonts`, `customFontsCatalog`, `errorChrome`, `appName`, `showNotifications`, `showLoginInHeader`, `legalPages`, `cookiePolicy`.
- **Derivati in `aspetto`**: `aspetto.pannello` (da `colori.superfici`), `aspetto.transizioni` (vero tranne con `'fermo'`), `aspetto.pulsazione` (`'assente'`|`'lieve'`|`'marcata'`), `aspetto.colori.vividezza`; `aspetto.smoke` è nella forma risolta. Facoltativi solo `tono.forza`, `colori.sfondo`, `font.principale`, `og.testo`.
- **`movimento: 'fermo'`** spegne anche le View Transitions fra pagine (prima sempre attive), i fade d'ingresso (anche nei ruoli), le aperture (0s) e l'alone dei toggle attivi.
- **Patch**: dentro un gruppo si fonde campo per campo con la base, anche per `colori.palette` e per ogni ruolo di `ruoloPagina`; `undefined` significa "non specificato" e lascia il valore della base; `font.aggiuntivi` sostituisce quello della base; una voce di palette ereditata non si toglie. Un campo sbagliato o un valore fuori elenco è errore di `tsc` anche nella patch-funzione `(risolto) => patch`.
- **Validazione più stretta** (`validateDesignSystemPreset`, a ogni resolve in `buildSite` e in `generate:statics`, messaggi in italiano): valori fuori elenco con l'elenco ammesso, booleani non booleani, `og.testo` non funzione, `smoke.opacity` non finita o fuori 0–1, campi sconosciuti (radice, gruppo, ruolo), `ruoloPagina.naked`, font non validi (`font.principale` stringa che non è una voce di `SystemFont`; in `CustomFontDef`: `faces[].file` solo nome file `.ttf/.otf/.woff/.woff2`, `weight` 400 o 700, `family` senza `" \ ; { } < >` né a capo).
- **Nomi in `colori.palette` solo camelCase ASCII** (`^[a-z][a-zA-Z0-9]*$`): `oroChiaro` sì, `oro-chiaro`/`OroChiaro`/`rosé` no. Rifiutati anche i colori di tema di Bootstrap tranne `secondary` e `info`, i nomi della mappa `$colors`, i nomi che collidono con classi Bootstrap (`sm`, `center`, `bgPrimary`…), con variabili `--bs-*` esistenti (`borderWidth`…) o con i 22 token del tema (`surface`, `navBg`…), i suffissi `-rgb`/`-subtle`/`-emphasis`, due voci che producono la stessa classe o lo stesso token. Le classi restano in kebab-case (`oroChiaro` → `.btn-oro-chiaro`), le variabili in PascalCase (`--colorOroChiaro`).
- **Ruoli di pagina: un ruolo può solo spegnere** (breaking). Prima il ruolo vinceva sul design system in entrambe le direzioni; ora conta il design system risolto e un ruolo che non nomina un campo lo segue. Un ruolo non accende più ciò che il design system lascia spento: `showBreadcrumb: true` senza `breadcrumb.show: true`, `showPanel` con superfici senza pannello (`distinte`, `tenue`, `fusione`), `pageFade` con `movimento: 'fermo'`, `showSmoke` senza `smoke.enable`, `showNav`/`showFooter`/`showBrandIcon` con il gruppo spento. `fitViewport` resta deciso dal ruolo.
- **`naked`**: pagina nuda anche senza breadcrumb né smoke; non si personalizza (`ruoloPagina.naked` è un errore di validazione).
- **Preset condivisi di proprietà Engine**: `components/shared/design-systems/engine/` (aria, carta, giorno, notte, lanterna, ombra, lavagna, muro) al merge segue il template; per personalizzarli si estendono con `extendDesignSystem` o si copiano in un file di progetto.

**Al merge**: riscrivi i design system di progetto con i gruppi della tabella (anche nella patch-funzione); nomi di palette kebab → camelCase; codice che leggeva `ContestoSito.config.<campo>` dell'aspetto → `ContestoSito.config.aspetto.<gruppo>.<campo>`; `<app-breadcrumb [forceShow]>` → `[show]`. Un ruolo che accendeva breadcrumb, pannello, smoke o fade contro il design system va accompagnato dall'accensione nel design system (poi gli altri ruoli la spengono). Se avevi modificato un preset in `design-systems/engine/`, sposta le modifiche in un tuo design system che lo estende.

### og:image e font: misura del testo nel font che lo disegna

- Le larghezze dei caratteri (a capo e dimensione del badge) si leggono dai font reali in TTF, OTF, WOFF e WOFF2 (cmap formato 4 o 12) per ASCII, Latin-1, Latin Extended-A e `– — ‘ ’ ‚ “ ” „ • … €`, per ogni font di sistema e ogni font custom del catalogo (`font.principale`, `font.aggiuntivi`). Prima: solo il font custom attivo, solo la prima faccia. Il testo si misura nel font che lo disegna, compreso quello scelto da `og.testo` (prima si misurava sempre nel font del sito).
- Testo misurato e disegnato in NFC; i caratteri invisibili contano zero. Un carattere fuori tabella conta come la sua lettera base, altrimenti un em pieno: nel dubbio il testo va a capo invece di uscire dal badge.
- Grassetto: rapporto reale se `faces` dichiara una faccia 700, altrimenti la stima del grassetto sintetico di fontconfig; il regular si misura dalla faccia più vicina a 400 in stile normale, qualunque sia l'ordine di `faces`.
- Fallback: tabelle integrate (solo ASCII) senza font di sistema installati (dev fuori dal container) o con un font illeggibile; un font custom illeggibile si misura come Liberation. Decompressione WOFF/WOFF2 con tetto a 32 MB.
- Log all'avvio: una riga informativa se nessun font di sistema è installato, altrimenti un warn per ogni font che ripiega; file custom assente → riga informativa, corrotto → warn col motivo. Metriche lette una volta per processo: sostituito un file in `fonts/`, riavvia il server.
- `og.testo` accetta come `font` qualunque `SystemFont` o un font custom del catalogo (confronto per `key`); prima solo il font del sito o una voce di `addonFonts`. Un valore non valido si ignora con un avviso nel log, una volta per valore distinto.
- API: `PreviewSvgOptions.fontFamily` e `TitleBadgeOptions.fontFamily` (stringa) → `font` (`FontChoice`); nuovo `PreviewBuilder.fontPrincipale()`; `FontMetrics.measure` accetta la `key` del font; `customFontServerStack` (da `custom-font-detect.ts`) e `customFontWebStack` rimosse; `systemUiFonts` non più esportata; nuove `closestFace()` e `choiceKey()` in `font-system.ts`.

**Al merge**: codice di progetto che passava `fontFamily` a `PreviewBuilder` passa `font`; chi importava `customFontServerStack`, `customFontWebStack` o `systemUiFonts` usa `serverStackForChoice`/`resolveFonts`.

### Editor Markdown (`MarkdownEditorComponent`)

- Nuovo componente Engine `app-markdown-editor` (`core/engine/components/markdown-editor/`): campo di form per un testo che poi passa da `| markdown`, con `[(ngModel)]` o `formControlName` e stato disabled. Input: `inputId` (per `<label for>`), `ariaLabel`, `placeholder`, `rows` (default 8), `labels` (`MarkdownEditorLabels`, stessa forma di `UploadFormComponent.labels`).
- Colora la scrittura con il lexer della pipeline che renderà il testo (`MarkdownPipe.lex()`) e con la stessa regola sugli URL non sicuri; anteprima con l'output reale della `MarkdownPipe`.
- Barra accessibile (`role="toolbar"`, un solo Tab stop, frecce/Home/Fine): annulla, ripeti, grassetto, corsivo, titolo, sottotitolo, elenchi puntato e numerato, link, anteprima. Scorciatoie Ctrl/Cmd+Z, Y (o Maiusc+Z), B, I, K.
- Invio negli elenchi continua, risale di livello o chiude l'elenco e rinumera gli elenchi numerati; cronologia propria (una parola per passo, massimo 200 passi).
- Etichette nelle chiavi `mdEditor*` di `basic.*.json`, sovrascrivibili in `addon.*.json`.

Additivo, niente da fare al merge.

### Un solo caricamento del contenuto per pagina

`PageBaseComponent` rieseguiva il caricamento del contenuto nel browser con un `resource()` anche al montaggio della pagina, oltre al resolver del router: ogni pagina con `contentLoader` (e ogni pagina legale) scaricava il contenuto due volte. Il `resource()` è rimosso: il contenuto arriva solo dal resolver (`contentByResolve`), in SSR, all'idratazione e a ogni navigazione. Il cambio lingua naviga alla rotta dell'altra lingua (nuova istanza, il resolver riparte) e il cambio di un parametro fa rieseguire il resolver.

**Al merge**: niente da fare, salvo codice di progetto che si appoggiava al ricaricamento del componente fuori dal router (non previsto dal contratto).

### Conformità legale: pagine legali dell'Engine, `Features`, cookie banner, Privacy Policy, dati personali

- **Pagine legali rifatte (breaking, `site.ts`)**. La sezione `legal` funziona come `homePage`/`loginPage`: uno slot per pagina standard (`privacy`, `cookie`, `termsOfService`, `legalNotice`, `accessibility`), valorizzato con un `PageType` del progetto (nome libero) o con `{ page, updated: Date }`. Rotta (`/policy/<segmento>`, per lingua: vedi sotto), titolo e markdown li decide lo slot.
  - `privacy` obbligatorio; `cookie` obbligatorio con voci in `COOKIE_MAP` o `isWebApp: true`, e senza cookie la pagina non viene creata anche con lo slot valorizzato; slot assente = pagina non creata.
  - `updated` (formattata in UTC) compare sotto il titolo e finisce in `og:updated_time` e `dateModified`.
  - Pagine in più in `legal.extra` (`page`, `path`, `titleKey`, `descriptionKey`, `markdown`, `updated?`), chiavi i18n in `addon.*.json`, testo in un file per lingua `assets/legal/<markdown>.<lingua>.md`.
  - **Markdown sostitutivo**: `markdown: 'nome'` nella forma oggetto di uno slot standard fa della pagina il file `assets/legal/<nome>.<lingua>.md` (es. la Privacy Policy del proprio legale), senza parti, dati di navigazione generati, stato di accessibilità né identità; rotta, titolo, data e footer restano dell'Engine, e nella Cookie Policy anche l'elenco cookie (dopo il testo) e il pannello delle preferenze. `markdown` è un nome di file `[A-Za-z0-9_-]`, unico fra le pagine legali senza distinzione di maiuscole.
  - Una pagina dichiarata a mano in `pages` con lo stesso `PageType` vince: l'Engine non la crea né ne carica i testi.
  - Spariscono le chiavi `legalPages` e `cookiePolicy` di `site.ts` (in `SiteConfig` restano, derivate dagli slot), `STANDARD_LEGAL_PAGES`, `LegalPageConfig` con i 4 interruttori per pagina e `pages/policy/legal.pages.ts`. Le voci di `SiteConfig.legalPages` (`LegalPageSpec`) hanno `page` al posto di `pageType`.

  **Al merge**: dichiara gli ID legali nel `PageType` (la demo usa `legal.privacy`, `legal.cookie`, `legal.tos`, `legal.notice`, `legal.accessibility`), sostituisci `legalPages`/`cookiePolicy` con la sezione `legal`, cancella `pages/policy/legal.pages.ts`; in `nav.ts` un `spec.pageType` su `ContestoSito.config.legalPages` diventa `spec.page`.
- **`Features` in `global-settings.json` (breaking per chi ha login, mail o webhook)**. Committato e senza segreti, cinque booleani, voce assente = spenta:
  ```json
  "Features": { "Login": false, "PublicLogin": false, "Mail": false, "ErrorReporting": false, "Forms": false }
  ```
  - **Il flag è l'interruttore, la configurazione nel `.local` il requisito.** Configurazione presente con flag spento = funzione spenta; flag acceso senza configurazione = il backend non parte (`FeaturesOptions`).
  - **`Login`**: login riservato agli amministratori (pagina noindex e fuori sitemap, niente link in navbar, niente sezione nella Privacy Policy). **`PublicLogin`**: link in navbar e parte `login` della Privacy Policy; vince su `Login`. Sostituisce `loginPage: { page, showInHeader }`: `loginPage` torna un `PageType` nudo (`LoginPageConfig` rimosso). Entrambi spenti = pagina di login non creata.
  - **`Mail`** richiede `Mail.Host` + `Mail.FromAddress`; **`ErrorReporting`** richiede `ErrorReporting.WebhookUrl`; **`Forms`** accende solo la parte `form` della Privacy Policy.
  - Frontend: flag compilati in `environment.features`. `ClientErrorReportingService` (errori del browser verso il backend) è registrato solo con `Features.ErrorReporting` acceso; prima era sempre registrato.
  - Backend: `SecurityOptions.LoginEnabled` riflette i flag, `HasSecretKey` dice solo se la chiave c'è. `IEngineMailer.IsEnabled`/`IErrorReportingService.IsEnabled` = flag acceso e configurazione presente. Mailer spento → invio diretto 503 (`MailNotConfiguredException`, `error_mail_disabled`); `DeliveryService` non accoda email e registra il mancato recapito.
  - **`Security.Token.SecretKey`** (con login acceso): almeno 32 byte UTF-8, niente spazi o a capo iniziali o finali (rifiutata, non tolta in silenzio), diversa dal segnaposto di `global-settings.local.example.json`. Stessa regola nel backend all'avvio e negli script di deploy, che prima toglievano gli spazi e contavano caratteri.
  - **Frontend e backend non possono credere cose diverse**:
    - `generate:statics` si ferma su chiavi sconosciute o con maiuscole diverse, valori non booleani, `Features` nel `.local`, login acceso senza `loginPage` in `site.ts`;
    - `br1_load_config` (deploy) si ferma se il `.local` contiene `Features` o se base e `.local` uniti hanno chiavi che differiscono solo per le maiuscole (il backend non le distingue);
    - il server SSR (`server.mjs` avviato come processo principale, non `ng serve`) rilegge `Features` dal file montato come lo legge il backend ed esce con codice 1 se non coincide con quello compilato;
    - il backend non parte con un flag acceso senza la sua configurazione, con una `SecretKey` non valida, o con qualunque chiave `Features`/`Features:*` da variabili d'ambiente o riga di comando, qualunque sia il valore;
    - `deploy.sh` e `deploy-release.sh` ripetono i controlli prima di pubblicare.
  - I controlli di avvio del server SSR (compreso `assertRequiredEnv`) escono con codice 1: prima il gestore globale di `@angular/ssr` li intercettava e il processo usciva con 0.
  - `setup.mjs` genera `SecretKey` e `ApiConfig.Keys` e mette tutti i `Features` a `false`; senza `.local` (CI) `br1_load_config` genera valori usa-e-getta per le funzioni accese.
  - Credenziali demo di `AccountService` rifiutate in ogni ambiente tranne Development (prima solo in Production: Staging le accettava).

  **Al merge**: aggiungi `Features` con ciò che usi (login in navbar → `PublicLogin`, altrimenti `Login`; `Mail`/`ErrorReporting` se avevi la loro sezione nel `.local`, che senza flag resta inerte; `Forms` se il sito raccoglie dati da form); togli `Features` dal `.local` e da ogni variabile d'ambiente `Features__*`; porta `loginPage` alla forma nuda; codice di progetto che leggeva `LoginEnabled` come "c'è la chiave" passa a `HasSecretKey`; controlla che la `SecretKey` non abbia spazi ai bordi; in Staging servono credenziali vere in `AccountService`.
- **`Security.CryptoSecret` e `IEngineCrypto` rimossi** (`EngineCrypto`, la proprietà `Crypto` di `EngineApiController`, la chiave nello schema, nell'esempio `.local`, in `setup.mjs` e negli script di deploy): l'unico uso dell'Engine era l'export dei dati personali, ora in chiaro (sotto).

  **Al merge**: togli `Security.CryptoSecret` dal `.local` (lo schema non la prevede più); il codice di progetto che usava `Crypto`/`IEngineCrypto` porta una propria implementazione.
- **Markdown legali a pezzi, senza segnaposto (breaking per chi ha markdown legali propri)**. Ogni pagina è una cartella `assets/legal/<slug>/` con una sottocartella per parte, che contiene solo i file di lingua: `<slug>/<parte>/<lingua>.md` (es. `privacy/intro/it.md`, `privacy/login/en.md`). Le parti si concatenano in ordine fisso:
  - `intro` (obbligatoria, apre con `# Titolo`; BOM e righe vuote iniziali tollerati);
  - nella Privacy, ambito e dati di navigazione generati dall'Engine (sotto);
  - l'elenco cookie per categoria (solo Cookie Policy);
  - le parti per funzione, presenti solo se la funzione è attiva: nella privacy `login` (`Features.PublicLogin`), `form`, `mail`, `errorReporting` (`Features.Forms`/`Mail`/`ErrorReporting`), `analytics`, `profiling` (voci di quella categoria in `COOKIE_MAP`), `cookiePolicy` (la Cookie Policy esiste); nella cookie `tracking` (Analytics o Profilazione);
  - nella Dichiarazione di accessibilità, lo stato di conformità (sotto);
  - `outro` (facoltativa); nella Cookie Policy poi pannello preferenze e guida ai browser;
  - sempre ultima, la sezione identità resa dall'Engine; senza dati d'identità non compare, titolo compreso.

  Una variante facoltativa `<slug>/<parte>/off/<lingua>.md` (es. `privacy/mail/off/it.md`) prende il posto della parte a funzione spenta. Le pagine `extra` sono un file per lingua (sopra), senza parti né identità. Spariscono tutti i tag (`{{companyProfile}}`, `{{ragioneSociale}}`, `{{partitaIva}}`, `{{codiceFiscale}}`, `{{cookieList}}`, `{{cookieCategories}}`).
  - **Controlli di build** (`legal-check` in `generate:statics`): cartella o file dal nome non previsto; `intro` mancante in una lingua o che non apre con `# `; parte mancante per una funzione accesa; file facoltativo (`outro`, `off`, parte a funzione spenta) presente in una lingua del sito ma non in tutte; file `markdown` mancante in una lingua o che non apre con `# `; link `policy:` a uno slot che non esiste; con la Privacy composta, un titolare senza nome o recapito in `backend/data/identity.json` (`ragioneSociale` o `titolareDelTrattamento.nome`, più email, PEC o telefono). Il resto di `assets/legal/` (altri Markdown, allegati, cartelle) è del progetto e il build non lo guarda. Ignorati i file che iniziano con un punto, `Thumbs.db`, `desktop.ini`, `*~`, `*.swp`, `*.bak`. Lingue controllate = quelle servite dal sito.
  - **Caricamento**: il build scrive in `environment.legalFiles` quali file esistono per pagina e il resolver chiede solo quelli; i testi letti in SSR passano al browser in `TransferState` e l'idratazione non li riscarica. L'SSR del build servito legge da disco, `ng serve` via HTTP; `/assets/legal/*` è protetto dal path traversal. Un file aggiunto dopo l'ultimo `generate:statics` non si vede fino al riavvio.

  **Al merge**: i markdown standard del template arrivano nelle cartelle nuove; un figlio con testi propri li sposta in `<slug>/intro/<lingua>.md` (più `<slug>/outro/<lingua>.md` se serve), porta il testo di una pagina `extra` in `<markdown>.<lingua>.md`, cancella i vecchi file sciolti (`privacy.it.md`, `TOS.en.md`…), che non vengono più letti e che nessun controllo segnala (un proprio testo del legale si tiene dichiarandolo: `privacy: { page, markdown: 'privacy' }`), apre l'intro con `# Titolo`, divide le parti condizionali in `<slug>/<parte>/<lingua>.md` e toglie segnaposto e rimandi ai recapiti (ora sezione finale).
- **Dichiarazione di accessibilità senza segnaposto**. I segnaposto editoriali `_[…]_` spariscono, insieme al testo sul regime della Pubblica Amministrazione (Legge 4/2004, AgID). Lo stato di conformità lo scrive l'Engine (`AccessibilityStatementComponent`, chiavi `acc*` di `basic.*.json`) dai contenuti non accessibili noti dichiarati nello slot: `accessibility: { page, updated?, nonAccessibili: [{ descrizioneKey, motivo, alternativaKey? }] }`, testi in `addon.*.json`. Senza voci il testo pieno (progettato per WCAG 2.1 AA, European Accessibility Act), con voci il testo sulle criticità seguito dall'elenco. `accessibility/intro/` tiene titolo e una frase, `accessibility/outro/` redazione e segnalazioni.

  **Al merge**: i testi scritti nei segnaposto vanno in `accessibility/intro/`/`outro/` o diventano voci di `nonAccessibili`.
- **Identità delle pagine legali per pagina (breaking per chi usava `app-identity-render`)**. La sezione in coda mostra i campi che servono a quella pagina, fissati nella ricetta (`LegalRecipe.identity: { titleKey, fields: FooterField[] }`): Privacy e Cookie il titolare (art. 13 GDPR), Termini identità e contatti del gestore, Note legali l'identità completa (REA, capitale, liquidazione), Accessibilità i soli contatti. Prima ogni pagina mostrava tutto, capitale sociale compreso. `app-identity-render` e `hasIdentityContent` sono rimossi: `PolicyComponent` risolve i campi con `resolveFooterFields` (nuovo, in `footer-content.ts`) e li elenca con un `@for`, contatti coi componenti del footer.
- **Link nei testi legali**. Il GDPR è linkato su EUR-Lex nella lingua del file; il reclamo nella Privacy Policy si rivolge all'autorità di controllo del Paese dell'utente (art. 77 GDPR) invece di linkare il Garante italiano anche nella versione inglese. I rimandi alla Cookie Policy sono link: `[Cookie Policy](policy:cookie)` si risolve nel percorso dello slot nella lingua corrente (resta testo se la pagina non esiste; uno slot sbagliato ferma il build).

  **Al merge**: testi legali propri con link a pagine in un'altra lingua vanno riallineati allo stesso criterio.
- **Dati di navigazione dai fatti dell'installazione**. La sezione "Dati di navigazione" della Privacy la genera l'Engine (`renderNavigationData`, chiavi `nav*` di `basic.*.json`) da un file JSON per server, indicato da `frontend.hostingInfo` in `global-settings.local.json` (relativo alla cartella di `global-settings.json` o assoluto; schema `core/engine/legal/hosting-info.schema.json`, esempio `hosting-info.example.json`): fornitore e paese dell'hosting, CDN, reverse proxy, log (accessi, errori, applicazione) con i campi salvati e la conservazione reale (in giorni dove una rotazione a tempo la garantisce, altrimenti "a dimensione limitata, a rotazione", come i log dei container), e una sezione `backend` per il server delle API se gira altrove. Dalla configurazione l'Engine aggiunge l'ambito (il sito coperto, da `frontend.hostname`) e per quanto l'IP resta in memoria per il limite di richieste (la finestra più lunga di `Security.ApiConfig.RateLimiting`, quella dei login solo col login acceso; la frase sparisce con `Enabled: false`). Le soglie non entrano nel testo, né una CDN dichiarata assente. Ogni campo è facoltativo; un paese fuori dallo SEE vuole le garanzie del trasferimento. L'SSR lo legge e valida all'avvio (indicato ma assente o non valido = non parte), `br1_load_config` lo risolve e il compose lo monta in `/app/hosting-info.json` (`HOSTING_INFO_PATH`, `/dev/null` se non configurato). `privacy/intro/` tiene solo titolo e premessa: il titolo "Dati trattati e finalità" lo scrive l'Engine.

  **Al merge**: togli dai tuoi `privacy/intro/<lingua>.md` il titolo "Dati trattati e finalità" e la sezione "Dati di navigazione" (li genera l'Engine) e, in produzione, crea il file del server e indicalo in `frontend.hostingInfo`.
- **Dati di navigazione anche senza SSR**. `TransferState` porta i fatti alla pagina solo se questa è stata renderizzata dal server: sulle pagine `requiresAuth` (mai renderizzate dal server) non arrivano mai, e se una di quelle è la prima della sessione la Privacy aperta da lì mostrava il testo generico anche con `frontend.hostingInfo` configurato. `computeLegalFacts()` (`server-env.ts`) è ora la fonte unica, condivisa dal provider Angular e dal nuovo endpoint `/internal/legal-facts`: `PolicyComponent`, quando i fatti dal provider sono `null`, lo interroga una volta sola prima di ricadere sul testo generico.
- **Privacy Policy sul modello dell'informativa del Garante**. Dati di navigazione con la formulazione del Garante (acquisiti dai sistemi preposti al funzionamento del sito, impliciti nei protocolli di Internet: IP, URI/URL, orario, metodo, dimensione e stato della risposta, ambiente dell'utente); legittimo interesse concreto per ogni trattamento che lo usa (difesa da abusi e attacchi, protezione degli account, correzione degli errori); conservazione per criterio (log tecnici a dimensione limitata e rotazione, salvo accertamento di reati), perché i log del server, reverse proxy compreso, contengono l'IP; i diritti aggiungono tempi di risposta e verifica dell'identità (art. 12), il caso dei dati non riferibili a una persona (art. 11) e il ricorso all'autorità giudiziaria (art. 79).

  **Al merge**: se hai un reverse proxy (Nginx registra l'IP di serie), dichiara i suoi log e la loro durata nel file di `frontend.hostingInfo`.
- **`PolicyComponent` nell'Engine**: da `pages/policy/` a `core/engine/pages/policy/`, perché porta la composizione delle pagine legali (dati di navigazione, stato di accessibilità, identità, link `policy:`).

  **Al merge**: cancella `pages/policy/` dal progetto (la versione del template sta sotto l'Engine).
- **Path delle pagine legali per lingua**. Come il `path` delle pagine: di serie `termini`/`terms` e `accessibilita`/`accessibility` (prima fissi in italiano anche sotto `/en/`), `privacy`, `cookie` e `legal` uguali ovunque. Slot in forma oggetto e voci `extra` accettano `path` come stringa o `{ lingua: segmento }`, fuso sopra quello dell'Engine; una lingua che nessuno nomina usa il segmento inglese. Le URL inglesi `/en/policy/termini` e `/en/policy/accessibilita` diventano `/en/policy/terms` e `/en/policy/accessibility` (pagine `noindex`: link interni e sitemap seguono da soli).
- **Cookie banner**:
  - Rifiuta, Accetta e Salva scelte sono tutti `btn-primary`, con pari evidenza come chiedono le Linee guida cookie del Garante del 10/06/2021 (prima con una sola categoria Accetta era verde e Rifiuta aveva solo il bordo).
  - Aggiunta la X di chiusura, che equivale a Rifiuta tutto, con la frase che lo spiega in `introBannerCookie`, ora sempre il testo del banner (`testoBannerCookie` rimossa).
  - Lo switch dei tecnici non obbligatori parte spento: uno switch già attivo non è consenso valido (sentenza CGUE Planet49).
  - GPC rifiuta solo Analytics e Profilazione, mai i tecnici, e non sovrascrive una scelta già salvata. L'avviso GPC compare solo per le categorie che il segnale tiene davvero spente e nomina solo quelle (nuove chiavi `gpcRilevatoAnalyticsBannerCookie`, `gpcRilevatoProfilazioneBannerCookie`).
  - `bearerToken` compare nella Cookie Policy anche con il login riservato.
- **Privacy Policy** (`assets/legal/privacy/`) riscritta secondo l'art. 13 GDPR, con solo i trattamenti che l'Engine di serie fa davvero:
  - titolo e premessa (`intro`); dati di navigazione e limite di richieste li genera l'Engine (sopra);
  - login, form, email, segnalazioni errori, statistiche e profilazione (una parte ciascuno, con base giuridica e conferimento);
  - titolare, hosting e fornitori delle funzioni attive come responsabili del trattamento (art. 28), nessuna decisione automatizzata, diritti, reclamo all'autorità di controllo del Paese dell'utente e ricorso al giudice (`outro`).

  Prima dichiarava di non raccogliere dati personali. **Un figlio aggiunge a mano solo il resto**: fornitori extra-UE, contenuti incorporati, trattamenti propri del dominio.
- **`GET /me/data`** restituisce JSON leggibile, `{ "data": { "upload": ["slug", …] } }` o `{ "data": null }`, invece del blob cifrato con `Security.CryptoSecret` che l'interessato non poteva aprire (artt. 15.3 e 20 GDPR); riservatezza affidata a HTTPS e login.
- **`DELETE /me/data`**: in un'unica transazione sostituisce l'id dell'utente nel registro `BlobOwnership` (proprietario e autore delle cancellazioni) con un id `anonimo-<guid>`, uno per cancellazione, poi cancella l'account (`AccountService.DeleteAccountAsync`). I file restano e la Privacy Policy lo dice. Il JWT resta valido fino a scadenza e un upload fatto con quel token registrerebbe di nuovo l'id reale: il client scarta il token alla risposta 204 (il frontend del template non chiama `/me/data`; chi lo espone gestisce il logout).
- **Upload senza posizione**: upload e sostituzione (`POST /blob/up`, `PUT /blob/{slug}`) passano da `ImageLocationScrubber`, senza ricodifica (pixel, profilo ICC e orientamento intatti):
  - JPEG: svuota il GPS dell'EXIF; scarta XMP ed XMP esteso, APP13 (Photoshop/IPTC) e APP2 MPF; tronca ciò che segue l'immagine principale (video Motion Photo, immagini secondarie, gain map Ultra HDR);
  - PNG: svuota il GPS dell'`eXIf`; scarta i chunk di testo con XMP o profili raw exif/xmp/iptc; tronca dopo IEND;
  - WebP: svuota il GPS dell'EXIF; scarta il chunk XMP (e il flag in VP8X); tronca oltre il RIFF;
  - resta il resto dell'EXIF (seriale del dispositivo, proprietario, data di scatto); HEIC, AVIF, TIFF e ogni altro formato passano invariati;
  - un file riconosciuto come JPEG, PNG o WebP la cui struttura non si legge fino in fondo è rifiutato con 400 `error_invalid_image` e non viene salvato; oltre ~2 GB → 413.

  **Al merge**: un client che carica immagini gestisce il 400 `error_invalid_image`; gli upload già presenti non vengono ripuliti.
- **`setup.mjs`**: il figlio nasce con `legal: { privacy }`, col footer di serie dell'Engine (P.IVA, dati societari, social), che prima veniva sostituito da un resolver vuoto, con tutti i `Features` spenti e la `SecretKey` già generata.
- **Testi e chiavi i18n**:
  - descrizione di `consent_log`: ultima scelta salvata sul dispositivo, non un registro probatorio;
  - descrizione della categoria Analytics: tolto "anonima";
  - GPC presentato come rifiuto, non come "non vendere";
  - rimosse da `basic.*.json`: `testoBannerCookie`, `privacyPolicyTitolo`, `privacyPolicyIntestazione`, `cookiePolicyTitolo`, `cookiePolicyIntestazione`, `datiPersonaliPolicy`, `sicurezzaPolicy`, `cosaSonoCookie`, `comeLiUsiamoCookie`, `controlloCookie`, `modifichePolicy`, `nomeListaCookie`, `categoriaListaCookie`, `descrizioneListaCookie`; aggiunte `gestoreSitoPolicy`, `gpcRilevatoAnalyticsBannerCookie`, `gpcRilevatoProfilazioneBannerCookie` e, nei `.resx` del backend, `error_invalid_image`.

  **Al merge**: le sovrascritture in `addon.*.json` delle chiavi rimosse restano orfane: toglile.
- **`.github`**: eliminato `copilot-instructions.md` (regole Azure estranee al progetto); template di PR e issue e `SECURITY.md` citano `Features.Login`/`Features.PublicLogin` al posto di `LoginEnabled`.

### Configurazione Media e Notifiche (global-settings.json)

Rimosse configurazioni hardcoded da backend e frontend.
- **Media**: `EngineBlobController` ora accetta un `size` e lo valida contro `ALLOWED_WIDTHS` (`asset-config.ts`, whitelist fissa dell'Engine, rispecchiata lato C# in `EngineBlobController.AllowedWebOptSizes` — non una scelta per-progetto, un figlio non ha motivo di volere le sue larghezze). Se la dimensione richiesta è mancante o fuori whitelist, effettua un log di warning e usa la dimensione mediana, non ricadendo forzatamente sulla dimensione massima. Introdotta `Media.WebOptQuality` nello schema (questa sì per-progetto: qualità WebP della variante ottimizzata).
- **Notifiche SSE**: introdotti `Notifications.HeartbeatSeconds` (default 25s) e `Notifications.ReconnectDelaySeconds` (default 5s) nello schema. `EngineNotificationStreamController` ora usa questi valori.

### Frontend: Layout Navbar e Meta Tag

- **Navbar Overflow Fix**: il ricalcolo dell'overflow in `navbar.component.ts` ora usa un `ResizeObserver` che osserva esplicitamente il brand, il menu utente e il selettore lingua. Inoltre, attende `document.fonts.ready` prima del primo calcolo: questo risolve i bug storici in cui il menu ad overflow si calcolava male prima che il font custom (più largo o più stretto) venisse caricato.
- **Telephone Meta Tag**: aggiunto `<meta name="format-detection" content="telephone=no">` in `index.html`. Questo blocca iOS Safari/Chrome dal trasformare falsi positivi lunghi (es. P.IVA o CF) in link cliccabili azzurri che rompono la UI. I veri numeri di telefono restano pienamente supportati tramite markup esplicito (`<a href="tel:...">`) generato dai componenti (es. `ContactUrl.phone`).

### UX Aggiornamenti PWA (VersionCheckService)

- Aggiunto hook `onVersionUpdateAvailable(apply: () => void)` al `SiteConfig` (configurabile in `siteBuilder.ts`). Permette a un progetto figlio di deviare il comportamento di aggiornamento di default (un `window.confirm` bloccante con hard reload forzato) e implementare una UX non invasiva o differita, essenziale per app con sessioni di inserimento dati lunghe.
- L'hook cattura eventuali errori silenziosi (fallback sul dialog di default) per non perdere la traccia degli aggiornamenti in caso di bug.
- Aggiunto intervallo configurabile `versionCheckIntervalMs`.

### Breadcrumb: Troncamento Intelligente e Titolo Pagina

- **Breadcrumb**: Aggiunto il troncamento intermedio intelligente in `BreadcrumbComponent`. Se la soglia viene superata, mantiene il primo elemento, gli ultimi due e sostituisce gli intermedi con un'ellissi (`...`).
- Aggiunta `breadcrumbMaxItems` in `SiteConfig` (gestito anche in `DesignSystemPreset`). Il default globale in `siteBuilder.ts` rimane `4`, attivando questa nuova "cosa fica" automaticamente su tutti i progetti.
- **SiteBuilder**: Introdotto `formatBrowserTitle(pageTitle, appName)` per sovrascrivere il formato del tag `<title>` e `og:title`.

### Identity: Riconoscimento e Contenuti Legali

- **Legali**: Le pagine Privacy e TOS ora espongono in fondo la variabile testuale `{{companyProfile}}` per il "Titolare del trattamento" / "Website owner".
- Spostata la logica regex degli orari (`isHm`) nel più robusto `isValidOpeningInterval` esposto in `identity-format.ts`.


### `ImgBuilderService` (pill/caption): sfondo di default allineato all'og:image, colore brand nudo invece di `colorPrimary`

Confrontando a parità di sito lo sfondo dell'og:image (`PreviewBuilder`, già `colorTema` nudo — vedi voce precedente) con quello di default di `ImgBuilderService.buildPillCanvas`/`buildCaptionCanvas`/`buildFittedCaptionCanvas` (pill/caption su una foto), i due potevano divergere: `roleColors()` (nessun `colorRole` esplicito) ricadeva su `colorPrimary`, che è `colorTema` scurito in OKLCH finché non raggiunge 4.5:1 di contrasto su una pagina chiara — pensato per bottoni/CTA, non per rappresentare il brand in un'immagine a piena superficie. Con un brand già scuro (es. `#131e55`, `#8E162B`) `colorPrimary` coincide con `colorTema` e la differenza passa inosservata; con un brand chiaro (es. `#f2c14e`) diverge vistosamente (`#946700`, un marrone). Stesso principio già scelto per l'og:image: il colore scritto in `global-settings.json` è sempre quello che appare, senza scurimenti impliciti da spiegare.

- `roleColors()` (privato): nessun `colorRole` → ora `colorTema`/`colorTemaText` (il brand nudo), non più `colorPrimary`/`colorPrimaryText`. `colorRole: 'primary'|'secondary'` resta una scelta esplicita legittima per chi vuole invece il colore dei bottoni/CTA del sito (es. un badge pensato per intonarsi alla UI, non al brand puro) — comportamento invariato in quel caso.
- **Breaking silenzioso solo per un brand chiaro**: chi non passava mai `bgColor`/`scrimColor`/`colorRole` espliciti vede ora uno sfondo più chiaro/fedele al brand invece che scurito — nessun figlio con un brand scuro nota differenza.
- Verificato: `tsc --noEmit`, `eslint`, `ng test` (123/123) puliti; palette calcolata dal vivo per più `colorTema` (scuro, chiaro, un rosso scuro reale da un figlio) — nessuna anomalia, contrasto testo/sfondo sempre ampiamente sopra soglia AA.

### Fix: cifre "fuori stile" nelle immagini OG e nel testo del sito (due cause distinte, stesso sintomo); più respiro nella caption di `ImgBuilderService`

Segnalato da un figlio reale (card fotografiche con testo overlay): numeri come orari o gradi comparivano visibilmente diversi dal resto del testo — dimensione e peso incoerenti, come renderizzati da un altro font. Verificato con `tsc --noEmit`/`eslint`/`ng test` (123/123) puliti, e riprodotto/confermato dal vivo (non solo a tavolino): build SSR reale (`npm run build` + `node dist/app/server/server.mjs`), route `/cdn-cgi/preview` colpita con payload cifrati veri (`PreviewCrypto.encrypt`) pieni di cifre/simboli, output PNG ispezionato. Il primo giro di verifica (stack riordinato, sotto) sembrava sufficiente sulla carta; solo generando un numero consistente di immagini reali attraverso la pipeline vera è saltata fuori la causa server, distinta da quella browser.

- **Causa 1 (browser, es. Safari/iOS)**: `stack()` (`font-system.ts`) componeva ogni font-family CSS come `famiglia, EMOJI, generic-family` — l'emoji SUBITO dopo il font scelto. Apple Color Emoji porta anche glifi di fallback per ASCII/cifre: se il font di progetto (spesso un decorativo/manoscritto senza numerali) non copre un carattere, il browser lo pesca da lì prima ancora di provare la famiglia generica. Riordinato a `famiglia, generic-family, EMOJI`: un carattere mancante trova prima una resa coerente nella famiglia generica, l'emoji resta comunque raggiungibile in coda per i veri emoji. Riguarda `webStack`/`systemFontWebStack`/`customFontWebStack` — resa browser (pagina live, canvas di `ImgBuilderService`).
- **Causa 2 (server, immagini OG — la più seria delle due, riproducibile senza bisogno di Safari)**: `serverStack`/`serverStackForChoice` (consumati da `PreviewBuilder` per rasterizzare via Sharp+librsvg/Pango) riusavano la STESSA stringa del browser, EMOJI incluso. Lì l'ordine non conta: se sull'host di rendering è installato un font emoji reale (es. Noto Color Emoji — presente su molte distro anche senza che il progetto lo scelga), fontconfig risolve "Apple Color Emoji"/"Segoe UI Emoji" (nomi puramente browser, senza file reale) proprio su quello, e Pango — assegnando un font per singolo glifo tra i candidati della fallback chain risultante — può preferire i suoi glifi keycap (cifre e pochi simboli) a quelli corretti della famiglia richiesta, qualunque sia la posizione nello stack. Riprodotto in isolamento (stessa stringa, Sharp/librsvg diretto): cifre/simboli visibilmente diversi dal testo, l'ordine dei tre-quattro elementi non cambia nulla. Nuove `stackServer`/`systemFontServerStack`/`customFontServerFamilyStack` (font-system.ts): stesso stack ma **senza** l'emoji — un'immagine OG pre-renderizzata non ha comunque mai bisogno di un vero glifo emoji a colori. `serverStackForChoice`/`resolveFonts().serverStack`/`systemUiFonts().serverStack` aggiornati di conseguenza.
- `ImgBuilderService.buildCaption`/`buildFittedCaptionCanvas` (fascia scrim con testo sopra/sotto un'immagine): il padding di default orizzontale era `fontSize` (1×) e verticale `fontSize * 0.6` — a ridosso del bordo su righe già al limite di `maxTextW`, poco leggibile. Nuove costanti `CAPTION_PAD_H_RATIO` (1.25×) e `CAPTION_PAD_V_RATIO` (0.75×), usate da entrambi i metodi. Un `paddingH`/`paddingV` esplicito nelle opzioni resta invariato, come sempre. Verificato su ~100 combinazioni sintetiche (3 font reali × 3 larghezze canvas × testi con cifre, incluso un numero lungo senza spazi per forzare lo split carattere-per-carattere): nessuna eccezione/overflow, `paddingH` effettivo +25% garantito in ogni caso.

### og:image: lo sfondo della card testuale torna al colore brand nudo (`colorTema`), non più rinforzato a contrasto WCAG AAA

Lo sfondo passava per due scurimenti in sequenza: `colorPrimary` è già `colorTema` scurito in OKLCH finché non raggiunge 4.5:1 contro il fondo pagina chiaro (tarato per un bottone su pagina chiara, non per rappresentare il brand); `strongFillColor` lo scuriva UNA SECONDA VOLTA per arrivare a 7:1 (AAA) contro nero/bianco puro. Per un `colorTema` scuro la somma è quasi un no-op (parte già oltre soglia), ma per un `colorTema` chiaro i due scurimenti si sommano: un pastello finiva per diventare una card quasi nera, ben oltre quanto un solo passaggio giustificherebbe — riscontrato su più figli.

- `ImgBuilderService.strongFillColor` rimosso (era usato solo da `og-preview.ts`).
- `og-preview.ts`: `strongBgColor` (= `strongFillColor(sitePalette.colorPrimary)`) → `cardBgColor` (= `sitePalette.colorTema`, il brand così com'è), usato sia per la card testuale a schermo intero sia per lo sfondo del badge/chip nella variante con immagine. Il testo overlay resta comunque al contrasto migliore tra nero e bianco (`ImgBuilderService.getReadableTextColor`), la stessa funzione già usata per ogni altro testo su sfondo colorato del sito — nessuna soglia minima garantita (a differenza del 7:1 di prima), accettabile qui perché un brand color è quasi sempre chiaramente chiaro o scuro, raramente un grigio-colorato a metà scala.
- **Eccezione consapevole a "og:image segue sempre la palette del design system attivo"** (vedi voce sotto, `ogImageFollowsPaletteOverrides` rimosso): `colorTema`, a differenza di `colorPrimary`, non risponde a `secondary`/`background`/`text`/`info`/`customPalette`/`backgroundVividness` — la card ora non segue un eventuale override della palette su quell'asse specifico. Scelta deliberata a favore della leggibilità: il colore scritto in `global-settings.json` è sempre quello che appare, senza scurimenti impliciti da spiegare.
- `frontend/README.md` aggiornato (§"Generazione og:image: la rotta `/cdn-cgi/preview`").
- Verificato: `tsc --noEmit` pulito.

### Ruoli custom: registrazione con la propria chiave in `ruoloPagina`, non più `EngineRoleRegistry` (declaration merging)

Registrare un ruolo di pagina in più richiedeva TypeScript declaration merging (`declare module { interface EngineRoleRegistry { sidebar: unknown } }`) in un file separato — corretto (l'unico modo per un file di Dominio di allargare un tipo già usato nell'Engine, verificato anche il perché un `enum` non può sostituirlo: compila ma produce un riferimento `undefined` a runtime) ma percepito come cerimonioso per un'operazione concettualmente semplice. Sostituito con una registrazione a runtime, nello stesso posto in cui si descrive il comportamento del ruolo — il compromesso esplicito: un typo si scopre al boot (`buildSite()`), non più in editor.

- `EngineRoleRegistry` rimosso. `PageRole` è ora `'default' | 'legal' | 'error' | 'naked' | (string & {})` — l'IDE suggerisce comunque i 4 di serie in autocomplete, ma il compilatore accetta qualunque altra stringa senza controllo di tipo.
- Un ruolo nuovo si registra scrivendo la sua chiave in `ruoloPagina` nel patch di `extendDesignSystem` (es. `ruoloPagina: { sidebar: { showNav: false } }`) — la chiave stessa è la registrazione, nessuna dichiarazione a parte e nessun metodo builder.
- **Rete di sicurezza**: `buildSite()` valida ogni `layout.role` contro i 4 di serie più quelli presenti in `ruoloPagina` nel design system attivo (`assertRuoloConosciuto`, `siteBuilder.ts`) — un `layout.role` con un typo (mai type-checked dal compilatore, vedi sopra) fa fallire il build con un errore leggibile invece di ricadere silenziosamente sui default globali.
- **Breaking per chi aveva già usato `EngineRoleRegistry`** (nessun figlio reale a oggi): un `declare module { interface EngineRoleRegistry {...} }` esistente non ha più alcun effetto — va convertito in una chiave in `ruoloPagina` nel patch del design system.

### Design system: `extendDesignSystem` (oggetto piatto) è l'UNICA grammatica, gli 8 preset condivisi hanno nomi skeuomorfici, nessun kit di test dedicato

Un design system, condiviso dall'Engine o scritto per un progetto specifico, si costruisce sempre allo stesso modo: `extendDesignSystem(base, patch)`, un oggetto piatto — nessuna gerarchia a classi, nessun builder, nessun registro nominato scelto per stringa. Prima esistevano DUE grammatiche per lo stesso concetto (una riservata all'Engine: `DesignSystemBase`/`override get` raccolti in `DESIGN_SYSTEM_PRESETS`, scelto con `shell.designSystem: 'nome'`) — nella pratica nessun progetto usava la scorciatoia per nome (tutti passano una factory importata), e nessun preset erediterebbe mai da un altro preset: la garanzia che la gerarchia a classi offriva (il compilatore blocca un getter rinominato) non serviva a nessuno, mentre un oggetto letterale tipizzato `DesignSystemPreset` dà la stessa sicurezza senza `override`/costruttori.

- `DesignSystemBase` e le sue 8 sottoclassi, `DESIGN_SYSTEM_PRESETS`/`DesignSystemPresetName` rimossi: `shell.designSystem` è sempre un `DesignSystemFactory` importato, mai più un nome stringa. Nuovo `emptyDesignSystem` (`design-system-presets.ts`): il punto di partenza minimo per `extendDesignSystem`, nessun campo forzato.
- Gli 8 preset condivisi sono file in `components/shared/design-systems/engine/` — una sottocartella solo per separarli semanticamente dai design system di progetto (stessa `components/shared/design-systems/`), scritti con `extendDesignSystem(emptyDesignSystem, {...})`, la STESSA grammatica, nessun livello privilegiato. Rinominati da nomi tecnici (`adaptive`, `standard`, `locked-dark`, ...) a nomi **skeuomorfici**, la sensazione fisica del preset invece del valore dei suoi campi — stessa logica con cui `muro` (il caso che ha motivato `backgroundVividness`) era già chiamato così: `Aria` (`adaptive`, nessun campo forzato), `Carta` (`standard`, pannello sempre chiaro — il default), `Lavagna` (`adaptive-dark-panel`, pannello sempre scuro), `Notte` (`locked-dark`, tono fisso scuro), `Giorno` (`locked-light`, tono fisso chiaro), `Lanterna` (`locked-dark-accent-panel`, un bagliore chiaro nel buio), `Ombra` (`locked-light-accent-panel`, una macchia scura sul chiaro), `Muro` (invariato).
- **Fix**: `mergeDesignSystemPreset` (usata da `extendDesignSystem`) fondeva `ruoloPagina` solo sui 3 ruoli di serie (`default`/`legal`/`error`) — un ruolo custom mappato nel preset base spariva in silenzio al primo `extendDesignSystem`, nessun errore né warning. Ora fonde ogni ruolo presente da un lato o dall'altro, qualunque sia.
- **Rimosso il kit di test dedicato ai design system** (`design-systems.spec.ts` — auto-discovery WCAG/struttura via `import.meta.glob`, `demo.design-system.spec.ts`/`example.design-system.spec.ts`, `assertDesignSystemAccessible` in `core/engine/testing/design-system-testing.ts`, e infine anche `theme.service.spec.ts` — tutti scritti nella stessa sessione): testavano il CONTENUTO di file (demo, esempio, gli 8 preset condivisi) o rifacevano un contrasto-brand su decine di colori ipotetici, entrambi già coperti altrove — il contrasto WCAG di una palette specifica è una scelta estetica cambiabile in qualunque momento, non un invariante dell'Engine da proteggere con un test unitario, e l'audit live (`scripts/test/live-audit.mjs`, Pa11y WCAG 2.1 AA su ogni pagina scoperta della build reale) già verifica il colore effettivamente configurato end-to-end, non un campione sintetico. La correttezza STRUTTURALE di qualunque design system resta garantita a runtime da `validateDesignSystemPreset`, chiamata da `extendDesignSystem` a ogni resolve. `design-system-presets.spec.ts` resta l'UNICO file di test del frontend: riscritto per usare solo fixture sintetiche (`emptyDesignSystem`, letterali `DesignSystemPreset`), copre il MECCANISMO dell'Engine (merge, catene di extend, ruoli custom, master lock, font), mai il contenuto di un file specifico.
- Commenti in `design-system-presets.ts`/`siteBuilder.ts` sfoltiti a ≤3 righe (erano diventati un muro di prosa, es. `PageRole` superava le 30 righe): il dettaglio/perché resta in frontend/README.md, il commento inline resta un puntatore leggibile in hover/IntelliSense.
- `frontend/README.md`/`AGENTS.md` aggiornati: nessun riferimento a classi/registro/kit di test, ogni esempio importa un preset condiviso per nome di file (`components/shared/design-systems/engine/<nome>.design-system.ts`).
- **Breaking per chi avesse scritto `shell.designSystem: 'nome'` o una classe che estende `DesignSystemBase`** (nessun figlio reale a oggi): il nome stringa va sostituito con l'import della factory omonima (rinominata secondo la tabella sopra); una classe propria va riscritta come `extendDesignSystem(emptyDesignSystem, {...})` — stesso `DesignSystemPreset` risultante, cambia solo la sintassi.
- Verificato: `tsc --noEmit`, `eslint`, `ng test` puliti (65/65, 1 file spec). Dal vivo in browser: `/che-faccio` (ruolo custom `vetrina`) senza breadcrumb contro `/social-feed` (default) con breadcrumb, un design system custom scritto su due colpi (`extendDesignSystem(lanternaDesignSystem, {...})` con palette/font/ruolo propri) renderizzato correttamente, e un `layout.role` non registrato (`vetrina` su un design system che non lo mappa) che fa fallire il boot con l'errore atteso — la rete di sicurezza regge anche dopo il rename.

### `backgroundVividness: number` sostituito da `superfici: 'distinte' | 'fusione'` — un solo campo invece di due da tenere sincronizzati a mano

"Vividezza" (un numero 0-1) era un nome difficile da spiegare senza già conoscerne la matematica interna — e viveva come campo indipendente da `showPanel`, anche se nella pratica i due erano sempre la stessa decisione: se le superfici (pannello, navbar/footer, hover, bordi) diventano TUTTE il colore esatto del brand (`muro`), un pannello di un colore diverso vanificherebbe la fusione, uno dello stesso colore sarebbe indistinguibile dal resto — "nessun pannello" è la conseguenza sensata, non una seconda decisione da ricordarsi di allineare a mano (`muro.design-system.ts` doveva scrivere `backgroundVividness: VIVIDEZZA_PIENA` **e** `showPanel: false` separatamente).

- `DesignSystemPreset.backgroundVividness` rimosso, sostituito da `superfici?: 'distinte' | 'fusione'` — `'distinte'` (default): ogni superficie resta un grigio/nero/bianco appena tinto, ben separata dalle altre. `'fusione'`: tutte diventano il colore esatto del brand, un unico campo di colore continuo — E implica `showPanel: false` se non impostato esplicitamente (nuovo `effectiveShowPanel` in `siteBuilder.ts`, usato sia dal master lock sia dal default globale di `SiteConfig.showPanel`).
- Sotto il cofano la matematica non cambia: `superfici: 'fusione'` risolve nello stesso `backgroundVividness: 1` di sempre per `ThemeService.computePalette` (`SiteConfig.backgroundVividness`, il campo RISOLTO, resta un numero — nessun cambiamento per chi consuma quello, es. `og-preview.ts`/`generate-statics.ts`). `VIVIDEZZA_NEUTRA`/`VIVIDEZZA_PIENA` restano esportate da `design-system-presets.ts` come i due valori dietro le quinte, non più come API pubblica del preset.
- `validateDesignSystemPreset` perde il controllo di range su `backgroundVividness` (0-1): non serve più, `superfici` è un'unione a due stringhe — un valore diverso da `'distinte'`/`'fusione'` non è nemmeno esprimibile senza bypassare i tipi.
- `muro.design-system.ts`: `backgroundVividness: VIVIDEZZA_PIENA, showPanel: false` → `superfici: 'fusione'` (una riga invece di due).
- **Breaking per chi avesse scritto `backgroundVividness` in un proprio design system** (nessun figlio reale a oggi): il campo non esiste più su `DesignSystemPreset`. Migrazione: `backgroundVividness: 1` → `superfici: 'fusione'` (e puoi togliere un `showPanel: false` scritto a fianco, ora implicito); nessun valore intermedio (`0.3`, ecc.) è più esprimibile — nessun caso reale l'ha mai usato.
- Verificato: `tsc --noEmit` pulito.

### `ogImageFollowsPaletteOverrides` rimosso: l'og:image segue sempre la palette del design system attivo

Il toggle esisteva per tornare a un calcolo "neutro" (solo `colorTema`, nessun override) invece di ereditare l'intera palette del sito — ma nessun preset condiviso lo aveva mai impostato a `false`, e la card di anteprima social è una decisione di sito quanto qualunque altro colore: non ha senso che possa scostarsi dal resto della UI. Rimosso in favore di un unico comportamento, sempre attivo.

- `DesignSystemPreset.ogImageFollowsPaletteOverrides` e `SiteConfig.ogImageFollowsPaletteOverrides` rimossi. `og-preview.ts` calcola `sitePalette` sempre con tutti gli override (secondario/sfondo/testo/info/customPalette/vividezza), senza più il ramo "neutro".
- `ogImagePlain` (se l'og:image mostra solo lo sfondo senza scritte) resta invariato — è una decisione indipendente, non legata alla palette.
- **Breaking per chi avesse scritto `ogImageFollowsPaletteOverrides: false`** (nessun figlio reale a oggi): il campo non esiste più, l'og:image eredita sempre la palette del design system attivo.
- Verificato: `tsc --noEmit` pulito.

### Aspetto e struttura del sito: dal JSON e da flag sparsi in `site.ts` a un design system con ruoli di pagina

L'estetica (colori, smoke) viveva in `global-settings.json` (`site.colorSecondary`/`colorBackground`/`colorText`/`colorInfo`/`site.smoke`); la struttura per pagina (nav/footer/pannello/breadcrumb/fade) viveva come flag sparsi — `layout.showNav`/`showFooter`/`showPanel`/`fitViewport`/`showSmoke`/`showBreadcrumb`/`pageFade` per singola pagina, `shell.showNav`/`showFooter`/`showPanel`/`showBreadcrumb`/`fixedTopHeader`/`panelForcedLight`/`pageFade` a livello di sito. Due fonti di verità per lo stesso concetto (pagina e sito potevano scostarsi in modi non sempre prevedibili), e un colore di progetto in un file JSON separato da tutto il resto dell'aspetto. Riunito in un solo posto: il design system attivo decide COME appare il sito, la pagina dichiara solo CHE COSA è.

- `global-settings.json`/schema: `site.colorSecondary`/`colorBackground`/`colorText`/`colorInfo`/`site.smoke` rimossi — `site` resta solo `description`+`colorTema`, l'unica identità/estetica minima di progetto. Tutto il resto è un campo di `DesignSystemPreset` (`design-system-presets.ts`, nuovo file, estratto da `siteBuilder.ts`).
- `siteBuilder.ts`: `ShellFlags` rinominato `RouteChrome` (`SHELL_DATA_KEY` → `CHROME_DATA_KEY`); `LeafPageInput.layout` perde tutti i flag di rendering, sostituiti da un solo `role?: PageRole`; `SiteShellConfig` perde gli stessi flag a livello di sito, sostituiti da `designSystem?: DesignSystemFactory`. Ogni ruolo (`SpecRuoloPagina`) decide nav/footer/pannello/fitViewport/smoke/breadcrumb/fade/icona di brand, con un interruttore MASTER sul campo globale omonimo del design system quando esplicitamente `false` — vedi frontend/README.md §"Ruoli di Pagina".
- `ShellNavResolver.brandIcon`: prima `boolean | string` (decideva sia QUALE icona sia SE mostrarla); ora solo `string` (QUALE) — SE mostrarla è `DesignSystemPreset.showBrandIcon`/`ruoloPagina.<ruolo>.showBrandIcon`, stessa regola di nav/footer/pannello.
- **Breaking, tocca ogni pagina/sito esistente**: un `layout.showNav`/`shell.pageFade`/`shell.panelForcedLight`/... in `site.ts` non compila più. Migrazione: sposta quei valori in un `ruoloPagina` (per ruolo di pagina) o in un campo diretto del design system (per l'intero sito) — vedi frontend/README.md §"Ruoli di Pagina"/§"Preset di Design System".
- Verificato: `tsc --noEmit` pulito su tutto il repo.

### Font: da file dedicato (`font-config.ts`) a campo del design system attivo

Il font era l'ultimo pezzo di estetica rimasto fuori dal design system: `frontend/src/styles/font-config.ts` esportava `siteFonts` (`webDefault`/`serverDefault`/`custom`), tenuto in un file di progetto separato apposta "per non generare conflitti di merge quando il template aggiorna il catalogo" — ma la tipografia è una decisione estetica come colore/pannello/nav, non merita un file a sé quando tutto il resto vive già nel design system.

- `font-config.ts` rimosso. `DesignSystemPreset` guadagna `webFont`/`serverFont`/`customFont` (i cataloghi `WEB_FONTS`/`ServerFont` in `font-system.ts` restano invariati); `siteBuilder.ts` risolve una volta sola in `ContestoSito.config.fonts` (`ResolvedFonts`), unica fonte per `ThemeService`/`server.ts`/`ImgBuilderService`/`PreviewBuilder`.
- `customFont` sostituisce ora ENTRAMBI `webFont`/`serverFont` senza un fallback intermedio sul font di sistema: prima un font custom si aggiungeva IN TESTA allo stack col default ancora presente come ripiego; ora, se il file dichiarato manca, il fallback salta dritto alla famiglia generica (sans-serif/emoji) — un font custom sostituisce la scelta, non si affianca a un default.
- **Breaking per chi avesse editato `font-config.ts`**: il file non esiste più. Migrazione: sposta `webDefault`/`serverDefault`/`custom` nel patch di `extendDesignSystem` del proprio design system (`webFont`/`serverFont`/`customFont`).
- Verificato: `tsc --noEmit` pulito.

### OG image: un font custom con family diversa dal nome interno fontconfig non ripiegava più in silenzio sul font di sistema

Sharp/librsvg (il motore che disegna le anteprime social) risolvono i font tramite fontconfig, che indicizza ogni font con un proprio nome interno — non necessariamente uguale alla `family` scelta in `customFont: { family, file }` (quella stringa è solo l'etichetta `@font-face` per il browser, legata all'URL del file). Se le due stringhe non coincidevano, l'SVG chiedeva a fontconfig un nome che non esisteva e ripiegava in silenzio sul font di sistema, pur avendo il file corretto sotto mano — nessun errore, solo un'anteprima social col font sbagliato.

- `custom-font-detect.ts`: nuovo `customFontServerFamily` (esegue `fc-scan --format '%{family[0]}\n'` sul file per leggere il nome REALE che fontconfig usa; `null` se `fc-scan` non è installato, es. `ng serve` locale su Windows) e `customFontServerStack` (come `config.fonts.serverStack` ma con la family sostituita da quella reale, se trovata). `preview-builder.ts` usa ora questo stack al posto di quello generico.
- Nessun cambiamento per chi non usa `customFont`, né per chi lo usa già con `family` coincidente col nome interno del font.
- Verificato: `tsc --noEmit` pulito.

### Footer: builder esteso oltre i link (`addField`/`addText`/`addSocialLink`/`addCustom`), `itemClass` su ogni voce

Il footer condivideva lo stesso builder dell'header (`addPage`/`addLink`/`addGroup`) — sufficiente per un menu di link, ma un footer istituzionale porta anche dati di identità (P.IVA, sede legale, orari...), testo libero, e contenuto arbitrario di progetto: prima andavano forzati dentro un `addLink` innaturale, o scritti a mano fuori dal builder.

- Nuovo `FooterSectionBuilder`/`FooterGroupBuilder` (`shell-nav.ts`): dentro un gruppo, oltre ad `addPage`/`addLink`/`addGroup`, si aggiungono `addField(FooterField.<Campo>, {itemClass?})` (nuovo enum `FooterField` in nuovo `footer-content.ts` — 19 campi da `Identity`, es. `PartitaIva`/`CodiceFiscale`/`SedeLegale`/`OpeningHours`; auto-nascosto se l'identità del sito non valorizza quel campo — "l'Engine possiede per intero la forma di `Identity`, il figlio non deve conoscere né la chiave di traduzione né la forma esatta"), `addText(label, value, {itemClass?, kind?, skipEmptyValue?})` (coppia libera, il `value` non è mai tradotto — è un dato), `addSocialLink(url, label?, {itemClass?, authOnly?})` (deliberatamente NON un `FooterField`: quali profili social mostrare è una scelta di progetto, mai dedotta in blocco da `identity.social`), `addCustom(component, {inputs?, itemClass?, authOnly?, key?})` (escape hatch via `NgComponentOutlet`, stesso ruolo di `kind: 'raw'` in `structured-data.ts`).
- Nuovo `FooterSectionBuilder.hideLegalStrip()`: spegne la striscia automatica delle pagine legali in `footer.component.ts`, per chi preferisce inserirle a mano in un gruppo custom.
- Nuovo `itemClass?` opzionale su OGNI voce di nav/footer (header incluso): una classe in più sul contenitore della singola voce, che si aggiunge allo stile di default senza sostituirlo.
- `ShellNavContext` guadagna `identity: Identity | null`, passato anche al resolver del footer (prima solo lingua/login) — permette a `nav.ts` di filtrare `identity.social` da sé (es. solo LinkedIn) invece di mostrarli tutti.
- **Fix, 2 bug reali in `shell-nav.service.ts`**: l'`effect` che ririsolve nav/footer/brandIcon era agganciato solo a lingua+login — su idratazione, `loading()` poteva leggere `false` un istante prima che `identity()` riflettesse il valore vero, congelando il footer con `identity: null` per sempre; ora l'effect include anche `identity() !== null`. `TransferState.set(...)` veniva chiamato anche dal browser (non solo da SSR), armando stato residuo per il resolve successivo; ora guardato da `if (!isBrowser)`.
- Nuova validazione dev-only `validateFooterBreadth` (avviso oltre 6 gruppi/50 voci totali, citando le linee guida UXPin sul footer design) accanto a `validateFooterDepth` (stesso tetto di profondità dell'header, duplicato apposta per non far dipendere l'header dai tipi del footer).
- **Breaking per chi avesse un resolver footer personalizzato**: il tipo del builder passato al resolver è cambiato (`FooterSectionBuilder` invece del `NavSectionBuilder` condiviso con l'header) — `addPage`/`addLink`/`addGroup` restano identici, le nuove funzioni sono in più.
- Verificato: `tsc --noEmit` pulito.

### Navbar: dropdown con altezza calcolata, tasto Escape, e due bug di overflow risolti

Il dropdown della navbar aveva più problemi trovati testando dal vivo: un sottomenu flyout invisibile o tagliato dall'overflow del pannello padre, uno scrollbar verticale spuria quando il flyout non ci stava, un pannello che poteva uscire dal viewport verso il basso senza scroll, e nessun modo da tastiera di richiuderlo con Escape (pattern ARIA menu-button).

- `_dropdown.scss`/`_submenu.scss`: `.navbar .dropdown-menu:has(.dropdown-submenu:hover, :focus-within, .expanded) { overflow: visible; }` — risolve overflow-x e overflow-y insieme (CSS non permette di tagliare un asse e lasciare libero l'altro sullo stesso elemento): quando un flyout di terzo livello è attivo, il pannello padre torna visibile invece di tagliarlo o generare uno scrollbar spuria.
- `nav-dropdown.component.ts`: nuovo `updateMaxHeight()` calcola lo spazio reale sotto il toggle (`window.innerHeight - rect.bottom - 16px`, minimo 160px) e imposta `--dropdown-max-height` all'apertura — un pannello lungo scrolla invece di uscire dal viewport.
- `min-width: min(18rem, 90vw)` / `max-width: min(28rem, 90vw)` sul pannello (prima solo `width: auto` + `white-space: normal`, che non allarga un pannello shrink-to-fit) — una voce con testo lungo va a capo invece di allargare il pannello a dismisura o tagliare il testo.
- `navbar.component.ts`: nuovo listener `(document:keydown.escape)` chiude qualunque dropdown di nav/lingua aperto e restituisce il focus al suo toggle (pattern ARIA menu-button) — senza `stopPropagation`, così un Escape che serve anche ad altro (es. chiudere una modale) continua a propagarsi.
- `outline: none` rimosso dal focus della voce dropdown (violava WCAG 2.4.7 — indicatore di focus da tastiera sempre visibile).
- Verificato dal vivo in browser durante lo sviluppo (flyout visibile, niente scrollbar spuria, pannello lungo scrolla, Escape chiude e restituisce il focus); `tsc --noEmit` pulito.

### `UserNavComponent`/`LoginFormComponent` passano da Engine a Dominio; `BaseLoginFormComponent` per personalizzare il login senza riscrivere submit/loading/errori

`user-nav.component.ts` e la variante base di `login-form.component.ts` vivevano in `core/engine/components/` — codice Engine, quindi in teoria "non da modificare", ma in pratica i due punti dove un progetto ha quasi sempre bisogno di intervenire (un avatar diverso, un campo username visibile invece che nascosto). Spostati in `components/shared/` (Dominio) come "contratto fisso" — path e selettore garantiti stabili (`navbar.component.ts` li importa per nome esatto), il contenuto è libero di cambiare.

- `components/shared/user-nav/`: spostato verbatim da `core/engine/components/user-nav/` (nessuna logica cambiata, solo il percorso).
- Nuovo `BaseLoginFormComponent` (astratto, `core/engine/components/base/`) accentra `AuthService`/`TranslateService`, il form reattivo (`username`/`password`), `isLoading`/`errorMessage`, `onSubmit()` e l'output `loggedIn` — un progetto che vuole un markup diverso (es. campo username visibile, come la nuova variante in `components/shared/login-form/`) scrive solo il proprio template, non riscrive submit/loading/errori. `core/engine/components/login-form/` (il default Engine) ora estende questa base; `pages/login/login.component.ts` consuma la variante di Dominio.
- Nuovo `identity-format.ts`: `hasText`/`formatAddress`/`formatCurrency`/`countryName`/`BadgeTone` estratti da `identity-render.component.ts` (che li importa invece di ridichiararli) — servono anche a `footer-content.ts` (`addField`, sopra), che formatta un indirizzo o una valuta esattamente come `app-identity-render`, non con una seconda implementazione copiata a mano.
- **Breaking per chi avesse importato `UserNavComponent` dal vecchio percorso Engine**: `core/engine/components/user-nav/` non esiste più, il percorso è `components/shared/user-nav/`.
- Verificato: `tsc --noEmit` pulito.

### "Design System Gallery" rinominato "Style Guide" — libera il nome per il vero `DesignSystemPreset`

Il catalogo visivo di colori/tipografia/bottoni/badge/alert/form si chiamava `design-system-gallery`/`app-design-system-gallery` — un nome che, dopo aver introdotto il vero concetto di design system (`DesignSystemPreset`, sopra), avrebbe generato confusione fra "la pagina che mostra i colori" e "il sistema che li decide". Nessun cambiamento di contenuto o comportamento, solo il nome.

- `design-system-gallery.component.ts`/`.html` rimossi, sostituiti da `style-guide.component.ts`/`.html` (stesso contenuto). Selettore `app-design-system-gallery` → `app-style-guide`.
- i18n rimossa dal componente (12 chiavi tolte da `basic.it.json`/`basic.en.json`): un catalogo di nomi di classi Bootstrap non è contenuto utente da tradurre, e il suo pubblico (chi implementa o fa design review) legge comunque una sola versione.
- Verificato: `tsc --noEmit` pulito, i18n-check pulito (nessuna chiave orfana).

### Docs: limiti e comportamenti impliciti di feature già esistenti (lightbox, blob, notifiche, error reporting, og:image, cache immagini, ImgBuilderService), fix di un esempio `ogImage` obsoleto

Diverse feature dell'Engine hanno un comportamento con un costo o un limite reale (richieste di rete aggiuntive, tetti impliciti, fallback silenziosi) che viveva solo come commento nel codice sorgente, mai risalito alla documentazione consumabile — trovato ripartendo da una domanda su un caso specifico (il lightbox immagini) e poi verificato più in ampiezza sull'intero Engine.

- Nuova sezione `ENGINE.md` § "Limiti e comportamenti impliciti": indice rapido di sette comportamenti non ovvi, ciascuno con il link al README dove ora vive il dettaglio pieno.
- `frontend/README.md`: risoluzione sempre massima (1920px) del lightbox indipendentemente dalla width della miniatura, apertura programmatica di `ImageLightboxService`; nuova sezione `OgImageRef: asset statico o blob dinamico` (feature `{ blobGuid }` esistente ma finora non documentata affatto, col relativo costo — doppio fetch di fallback, doppia decodifica `sharp` — se l'originale supera il tetto di decodifica del blob storage); tetto di concorrenza `IMAGE_JOBS_MAX` sui job `sharp` (mai citato, nemmeno in `DOCKER_README.md`); clamp dimensionale silenzioso e canvas "tainted" su CORS mancante in `ImgBuilderService`.
- `backend/README.md`: tetto di 40 megapixel su `GET /blob/{slug}?webopt=true`, indipendente da `MaxUploadSizeBytes`; buffer per-connessione delle notifiche SSE (100 messaggi, `DropOldest`) e perché `Publish()` ritorna comunque `true` su uno scarto silenzioso; assenza di throttling/deduplica nell'error reporting (server e client) e `BackgroundQueue.TryEnqueue` non controllato nei due punti in cui l'Engine stesso accoda una segnalazione.
- **Fix**: l'esempio di `otherSEO` in `frontend/README.md` usava ancora `ogImage: 'og-cover'` (stringa nuda) — non compila più da quando `OgImageRef` è diventato `{ id } | { blobGuid } | false`. Sostituito con `{ id: 'og-cover' }`, scoperto proprio scrivendo la nuova sezione su `blobGuid`.
- Verificato: ogni comportamento aggiunto confrontato riga per riga col codice sorgente citato prima di scriverlo (non solo il finding di un agente di ricerca); grep mirato sui cinque file di documentazione per confermare l'assenza prima dell'aggiunta, evitando duplicati.

### Fix: pulsante di chiusura del lightbox tagliato fuori dal viewport su immagini alte

Il pulsante era posizionato 2.75rem sopra l'immagine: con un'immagine verticale o una finestra bassa (poco spazio libero sopra il contenuto centrato), finiva quasi del tutto fuori dal viewport invece che solo più vicino al bordo.

- Il pulsante resta ora sempre sovrapposto dentro l'angolo in alto a destra dell'immagine, come già accadeva solo sotto i 480px — rimossa la media query, unico comportamento per ogni dimensione.
- Verificato dal vivo: riprodotto il taglio con una finestra bassa (550px), confermato risolto dopo il fix; nessuna regressione a dimensione normale.

### `Security.ApiConfig`: chiavi API e rate limiting raggruppati, soglie non più hardcoded nell'Engine

Le chiavi API e le soglie del rate limiter erano due proprietà indipendenti direttamente sotto `Security` — le seconde, per giunta, costanti scritte in `Engine/Security/SecurityExtensions.cs`: per cambiarle un figlio doveva modificare un file dell'Engine, perdendo l'edit al primo merge dall'upstream. Concettualmente sono la stessa cosa (chi entra nell'API e quanto può chiamarla), ora raggruppate in un unico `Security.ApiConfig`.

- **Breaking**: `Security.ApiKeys` è ora `Security.ApiConfig.Keys`. Migrazione: sposta l'array dentro un nuovo oggetto `ApiConfig` in `global-settings.local.json` (e nell'example) — `setup.mjs`, `scripts/deploy.sh`/`deploy-release.sh` e `scripts/lib/br1-config.sh` generano già la forma nuova.
- Nuova `Security.ApiConfig.RateLimiting`: `Global.PermitLimit`/`WindowSeconds` per la soglia generale, `Login.PermitLimit`/`WindowSeconds` per `POST /auth/login`, `Enabled: false` per disattivare del tutto l'enforcement (le policy restano registrate — `[EnableRateLimiting("login")]` continua a risolvere — solo senza effetto pratico: pensato per chi ha già un WAF/reverse proxy che applica le proprie soglie a monte). Senza questa sezione in config, i default sono 500 req/min globali e 5 req/min sul login, enforcement attivo — il tetto globale è più alto di quanto sembri necessario di primo acchito apposta: una singola pagina con una decina di immagini dinamiche (`GET /blob/{slug}`) più le chiamate API di corredo può avvicinarsi rapidamente a un tetto stretto anche per una sessione di navigazione normale, non solo per abuso.
- `AddTemplateSecurity` (`Program.cs`) accetta ora un `Action<RateLimiterOptions>` opzionale, invocato per ultimo dentro `AddRateLimiter`: un progetto che vuole andare oltre i due numeri (partizionare per utente invece che per IP, un algoritmo diverso, policy aggiuntive per un proprio endpoint) riceve le stesse `RateLimiterOptions` e può aggiungervi o sovrascriverne membri, senza toccare l'Engine.
- Verificato: `dotnet build` backend pulito, `tsc --noEmit` frontend pulito. Dal vivo con curl: API key letta dal nuovo percorso (200 con chiave valida, 401 senza); soglia globale abbassata a 2-3/min → 429 dalla richiesta successiva al limite; `Enabled: false` → nessun 429 né sulla soglia globale né su quella di login, anche molto oltre i default; nessuna sezione `ApiConfig.RateLimiting` in config → comportamento di sempre invariato.

### Storage blob: da implementazione di Dominio a `FileBlobStore`/`EngineBlobController` dell'Engine, con proprietà tracciata (EF Core/SQLite)

Il vecchio `BlobStore`/`BlobController` viveva nel Dominio (`Store/`, `Controllers/`), un file di progetto che ogni figlio possedeva e modificava direttamente — ma lo storage binario è I/O generico con un'unica implementazione plausibile, non una forma specifica di progetto come `IContentStore`: teneva il figlio a carico di un pezzo che non doveva scegliere, e senza nessun controllo su CHI potesse cancellare cosa.

- Nuovo `FileBlobStore` (Engine, `Engine/Blob/Blob.cs`): classe concreta (non interfaccia, YAGNI — un'interfaccia sarebbe cerimonia senza un secondo storage reale all'orizzonte), metodi `virtual`: `SaveAsync`/`GetInfoAsync`/`OpenReadAsync`/`DeleteAsync`/`ReplaceAsync`, più `MaxUploadSizeBytes` (proprietà, non config: un progetto può cambiare il numero o l'intera logica di calcolo — per ruolo utente, piano dell'account...). `EngineBlobController` (Engine, `sealed`) espone `GET`/`POST up`/`PUT {slug}`/`DELETE {slug}` su `/blob`: nessun controller di dominio da scrivere, nessuna sottoclasse per servire altri binari.
- `Store/AppBlobStore.cs` (di progetto, come `AppIdentityStore.cs`) estende `FileBlobStore`: passthrough di base su tutto, override mirati dove serve. Aggiunge il controllo di proprietà sulla `DELETE`/sostituzione: solo chi ha caricato lo slug (o un utente con ruolo `admin`) può cancellarlo, tracciato da nuovo `BlobOwnershipRegistry` su nuovo `AppDbContext` — EF Core, SQLite (`db/app.db`, cartella separata da `uploads/` apposta). Uno slug senza proprietario registrato (caricato prima che il registro esistesse) non blocca nessuno, permissivo di default.
- "Modifica" = `ReplaceAsync` (salva il nuovo, poi cancella il vecchio): lo slug resta immutabile per non rompere `Cache-Control: immutable` sulla `GET`. Cancellazione in due passi separati (autorizzazione senza effetti collaterali, poi commit database e SOLO SE il file esiste davvero cancellazione fisica) — mai una riga "cancellato" per un'operazione che di fatto non ha fatto nulla, mai il file sparito prima che il database lo sappia. Un file orfano dopo un crash fra i due passi viene ripulito da `AppBlobStore.CleanupOrphanedFilesAsync()`, uno sweep all'avvio.
- `MaxUploadSizeBytes` essendo ora runtime (non più un `[RequestSizeLimit]` fisso a compile-time) da solo non basta: il tetto di default del server (Kestrel/IIS, ~28-30 MB) rifiuterebbe comunque la request con un errore generico prima che il controllo puntuale scatti. Nuovo `DynamicUploadSizeLimitFilter` alza il tetto del server al valore corrente prima del model binding (con un margine per l'overhead multipart) e, se il client dichiara già un `Content-Length` chiaramente eccessivo, risponde subito con un 413 strutturato/localizzato senza nemmeno iniziare a leggere il body.
- `RequireLogin` combina API Key + JWT Bearer sulla stessa policy: una richiesta senza alcun Bearer (ma con API key valida) risultava comunque "autenticata" per ASP.NET Core — basta che UNO dei due schemi abbia successo — quindi il fallimento del requisito sul ruolo diventava un 403 invece di un 401, anche senza aver presentato nessun token. Nuovo `LoginChallengeResultHandler` (Engine) forza 401 quando specificamente il JWT non ha superato l'autenticazione; un token valido ma senza il ruolo richiesto resta correttamente 403.
- **Breaking per ogni figlio che aveva esteso `Store/BlobStore.cs`/`Controllers/BlobController.cs`:** entrambi i file sono rimossi. Migrazione: sposta le tue validazioni/override in `Store/AppBlobStore.cs` (già presente, stesso pattern di `AppIdentityStore.cs`); se sovrascrivevi solo il limite di dimensione via `[RequestSizeLimit]`, sovrascrivi ora `MaxUploadSizeBytes`.
- Verificato: `dotnet build` backend pulito (0 warning, 0 errori). Dal vivo con curl contro un'istanza reale: upload/get/put(replace)/delete nel percorso normale; ownership negata per un non-proprietario su delete e su replace (JWT forgiato per un utente inesistente, nessun secondo account demo disponibile) e concessa per un admin, senza orfani lasciati sul tentativo negato; upload a 35/50/60 MB per verificare il margine sul tetto del server e il 413 anticipato; sweep degli orfani su un caso simulato, un file davvero non tracciato (sopravvive) e una cancellazione normale (non lascia nulla); 401 senza Bearer su upload/delete, 403 invariato su un JWT valido ma senza i permessi giusti.

### Lightbox per immagini (CDK Overlay, WAI-ARIA)

Un'immagine a piena risoluzione non aveva modo di aprirsi ingrandita se non navigandoci sopra o aprendola in un'altra scheda.

- `ImageLightboxService` (Engine, CDK Overlay: backdrop, scroll block, chiusura su Escape/backdrop-click, focus trap e ripristino) apribile da due punti: `[appAssetLightbox]="true"` su `AssetDirective` (per un `[appAsset]` risolto da `AssetService`) e `[appLightbox]="miaBlob()"` su nuova `LightboxDirective` (per un `Blob` locale, es. un canvas — l'opt-in è la presenza stessa del `Blob`, niente flag separato). Entrambe condividono l'attivazione (cursore/tabindex/role/tastiera) via nuova `LightboxActivatable`, così un fix di accessibilità su una vale anche per l'altra.
- `role="button"` sull'`<img>` (necessario per l'attivazione da tastiera) fa calcolare il nome accessibile con l'algoritmo generico invece di quello specifico di `<img>`: `alt` da solo smette di contare. `LightboxActivatable` specchia `alt` su `aria-label` quando l'affordance è attiva — trovato da un fallimento CI reale (pa11y, WCAG2AA.4_1_2/H91.Img.Name) dopo il merge iniziale, non in review.
- Verificato: build di produzione frontend (type-check incluso); dal vivo in browser su entrambi i punti di attivazione (apre, Escape chiude, focus torna); pa11y in locale sulla stessa pagina che aveva fallito in CI — riprodotto l'errore rimuovendo temporaneamente l'`aria-label` (stesso identico messaggio), confermato sparito col fix.

### Icona di brand in navbar e `og:image`/`twitter:image` da un blob dinamico

Il flag statico `showBrandIconInHeader` (booleano fisso in `site.ts`, build-time) non lasciava spazio per un'icona diversa dal favicon calcolata a runtime, né per un'immagine di anteprima social diversa da un asset compilato nel bundle — utile per un contenuto dinamico (un articolo, un progetto) che porta la propria immagine senza che nulla vada registrato a build time.

- `showBrandIconInHeader` **rimosso**, sostituito da `ShellNavResolver.brandIcon` (nuovo campo opzionale, risolto a runtime insieme a `header`/`footer`): `true`/assente → `favIcon` di sempre, `false` → nessuna icona, una stringa → chiave `mapping.json` o GUID di un blob, stessa risoluzione "mapping poi blob" già usata da `cdn-asset.ts`.
- Nuovo `OgImageRef` (`{ id?, blobGuid? }`) per `og:image`/`twitter:image`: `id` resta un asset statico, `blobGuid` risolve a runtime da `og-preview.ts` via `GET blob/{guid}`. Nuovo hook `SiteConfig.resolveBlobImageUrl` (default: convenzione `blob/{guid}?webopt=true`) — un figlio con un endpoint blob diverso sovrascrive solo questo, l'Engine non assume mai la forma dell'URL.
- **Breaking per ogni figlio con `showBrandIconInHeader` in `site.ts`:** al merge, la proprietà non esiste più. Migrazione: se serve un'icona diversa dal favicon, dichiara `brandIcon` in `nav.ts`; se bastava il comportamento di sempre, basta rimuovere la riga.
- Verificato: build di produzione frontend (type-check incluso).

### `OpeningHours`: sempre da codice, mai nello schema di `identity.json`

Orari operativi cambiano per motivi stagionali/di festività più spesso di quanto sia ragionevole legarli a un deploy — restava comunque un campo dello schema, valorizzabile a mano nel file.

- `openingHours` rimosso da `identity.schema.json` (e dal file demo `identity.json`, che lo aveva ancora popolato — violava lo schema aggiornato). Resta un campo di `SiteIdentity` in C#: si valorizza sempre via `AppIdentityStore.ComposeIdentityAsync` (già il punto documentato per comporre l'identità da fonti diverse dal file).
- Verificato: `dotnet build` backend pulito; JSON di schema e dati validati.

### `ExternalPageInput.requiresAuth` tipizzato a `never`

Il campo compilava su una pagina esterna ma non aveva alcun effetto: un link esterno non passa da `routing.ts` (nessun `canActivate` da applicare).

- `requiresAuth?: never` su `ExternalPageInput`: errore a compile-time invece di un flag silenziosamente ignorato. Per nascondere la voce a chi non è loggato resta `authOnly` su `addLink`.
- Verificato: `tsc --noEmit` pulito.

### `llms.txt`: da file generato al build a endpoint runtime, con pagine dinamiche (`dynamicParams`)

Come `sitemap.xml`, `llms.txt` generato a build time perdeva del tutto le pagine parametriche (i cataloghi dinamici) perché non enumerabili al build. È stato quindi promosso da asset statico a rotta dinamica.

- `public/llms.txt` **non è più generato da `generate-statics.ts`**: `llms.txt` è ora un endpoint (`GET /llms.txt`, `server/routes/dynamic-sitemap.ts`), montato nel Node SSR prima dello static handler. Ripete esattamente l'architettura collaudata per la sitemap: si unisce alle pagine statiche usando la stessa logica di `dynamicParams` interrogando il backend a runtime.
- **Condivisione cache e logica**: Usa la stessa cache e logica di invalidamento via `POST /internal/revalidate-sitemap` introdotta per la sitemap.
- **Breaking, solo se l'infrastruttura di deploy assume `llms.txt` come file statico**: stesso disclaimer di `sitemap.xml`. Un CDN che by-passa il Node SSR per file `.txt` potrebbe restituire 404 se non instradato correttamente.
- Verificato: build di produzione frontend e type-check puliti.


### Error tracking client-side: le eccezioni JS del browser arrivano allo stesso webhook di quelle server

`IErrorReportingService` (backend) segnalava già i bug lato API (§ voce precedente in questo stesso ambito, § 10 di `backend/README.md`) — ma un'eccezione JavaScript nel browser di un visitatore non passa da nessuna richiesta HTTP fallita, quindi non ci arrivava mai. Completa il meccanismo esistente sul lato che mancava, invece di costruirne uno separato.

- **Backend**: nuovo `EngineClientErrorController` (`POST diagnostics/ui-fault`, sola API Key — funziona anche per visitatori anonimi, stesso schema di `EngineNotificationStreamController`). Accoda a `IErrorReportingService.ReportAsync` esattamente come `ApiExceptionHandler` fa per i bug server. `ErrorReport` ha un nuovo campo opzionale `Source` (`"server"` default, `"client"` per questo endpoint) per distinguere le due fonti nello stesso canale — nessuna rottura per chi già consuma `ErrorReport`/`EngineErrorReporting`, è additivo.
- **Frontend**: nuovo `ClientErrorReportingService`, `ErrorHandler` globale registrato in `app.config.ts`. Copre sia gli errori che Angular già traccia sia — punto rilevante per un'app **zoneless** come questa, verificato dal vivo: senza `zone.js` un `ErrorHandler` da solo non riceve un errore da un `setTimeout` nudo o un listener DOM aggiunto a mano — quelli fuori da un contesto Angular, tramite `window.addEventListener('error'/'unhandledrejection')`. Spento in sviluppo, nessuna destinazione se il webhook backend non è configurato.
- Non breaking, additivo, zero-config per i figli.
- **Verificato**: `tsc --noEmit` pulito, build di produzione completa (browser + server); test dal vivo in Chromium sulla build di produzione — un errore fuori da un contesto Angular (che senza i listener `window` sarebbe passato inosservato, confermato) genera correttamente una `POST diagnostics/ui-fault` con `message`/`exceptionType`/`path`/`stackTrace`. Lato backend, `dotnet build` pulito (0 warning, 0 errori) e test end-to-end dal vivo (`dotnet run` + un webhook fittizio locale): la richiesta del browser arriva a `EngineClientErrorController`, viene accodata e il webhook riceve il JSON atteso con `source: "client"`; verificati anche il 401 senza API key e i fallback (`"(nessun messaggio)"`/`"ClientError"`) su un payload vuoto.

### Nuovo `WebVitalsService`: Core Web Vitals reali, raccolte ma senza destinazione di default

Il template misurava tanto (Lighthouse/pa11y in CI, contrasto WCAG calcolato) ma nulla di com'è davvero l'esperienza per chi visita il sito — solo audit sintetici, mai un utente reale con la sua connessione. `WebVitalsService` chiude questo buco lato Engine, senza decidere nulla che non gli spetti.

- Raccoglie LCP, INP, CLS, FCP, TTFB via la libreria `web-vitals` (zero dipendenze proprie). `init()` chiamato da `app.component.ts` accanto a `VersionCheckService.init()` — stesso punto, stesso pattern.
- Deliberatamente **senza destinazione di rete di default**: dove mandare questi dati (endpoint proprio, GA4, altro RUM) è una scelta di progetto, non dell'Engine. Zero chiamate in uscita aggiunte: le metriche finiscono in un signal (`metrics()`) osservabile con un `effect()` per chi vuole spedirle altrove, e in console (`console.debug`) solo in sviluppo.
- Non breaking, additivo: nessun figlio deve toccare nulla per riceverlo al merge — se nessuno legge `metrics()`, il servizio non fa altro che ascoltare eventi già emessi dal browser.
- Verificato: `tsc --noEmit` pulito, build di produzione completa (bundle browser + server) senza errori.

### `ImgBuilderService`: `drawImageCroppedTop` riassorbito in `drawImageFit` come terzo `fit: 'cropTop'`

Nello stesso giro che ha tolto lo sfondo sfocato da `'fittedCaption'` (voce sotto), il ritaglio-dal-basso era finito in un metodo a sé (`drawImageCroppedTop`), chiamato da `buildFittedCaptionCanvas` con un proprio `fillRect` di sfondo scritto a mano — un secondo percorso di compositing immagine, parallelo a `drawImageBackground`/`drawImageFit` che già servono `'pill'`/`'caption'`. Nessun bug, ma due framework invece di uno per lo stesso servizio.

- `drawImageFit` prende ora un terzo `fit: 'cropTop'` (stessa logica che aveva `drawImageCroppedTop`, spostata dentro senza modifiche). `drawImageCroppedTop` rimosso.
- `buildFittedCaptionCanvas` disegna la zona immagine con lo stesso `drawImageBackground` di `'pill'`/`'caption'` (`{ fit: 'cropTop' }`), non più con un `fillRect` + chiamata a parte: un solo punto di compositing per tutto il servizio, `'fittedCaption'` sceglie solo un `fit` che gli altri stili non usano di default.
- Non breaking (`drawImageCroppedTop` era privato, nessun consumer esterno) e non cambia il risultato: stessa identica matematica, solo spostata. Verificato: `tsc --noEmit` pulito; ri-eseguita la batteria di verifica automatica (6 rapporti immagine × 3 risoluzioni native × 2 lunghezze testo, 36 combinazioni con confronto atteso/ottenuto sulle dimensioni) — 36/36 identiche a prima del refactor, pixel per pixel per costruzione.

### `ImgBuilderService`: `'fittedCaption'` non sfoca più l'immagine — due zone separate, immagine sempre nitida ed eventualmente ritagliata

Con testo molto lungo su un'immagine di rapporto standard, `canvasH` cresce oltre l'altezza naturale dell'immagine per far entrare tutto il testo a scala 1. Il comportamento di base (`'blurred'`+`'contain'`, un solo canvas condiviso fra immagine e fascia testo) lasciava sempre una quota di sfondo sfocato visibile per riempire lo scarto fra il riquadro nitido e il resto del canvas — spostabile (un primo tentativo, `foregroundAlign: 'top'`, l'ha spinta tutta sotto invece che divisa sopra/sotto) ma non eliminabile: la sfocatura restava comunque una scelta di ripiego, non quello che l'utente aveva caricato.

Ripensato da zero: **niente più sfondo sfocato in `'fittedCaption'`**, in nessun caso.

- `buildFittedCaptionCanvas` non condivide più un canvas unico fra immagine e testo: compone due zone indipendenti, immagine sopra e fascia testo sotto, con la stessa dissolvenza (scrim + fade) che `buildCaption` usa già in `position: 'bottom'` — non più una riga netta fra le due.
- L'immagine è sempre disegnata nitida e a piena larghezza. Se la sua altezza naturale supera il tetto (nuova opzione `FittedCaptionOptions.maxImageRatio`, frazione della larghezza canvas, default `0.6`) viene ritagliata dal basso — mai zoomata sui lati (a differenza di un `'cover'` su un canvas più alto, che dovrebbe sacrificare i lati di un'immagine larga), mai deformata. Se l'immagine è già più bassa del tetto, nessun ritaglio.
- La fascia testo è dimensionata sul solo contenuto reale (`fitTextBlocks`), non più sul tetto "60% di canvasH" pensato per il vecchio canvas condiviso: niente più spazio vuoto sprecato intorno al testo.
- **Breaking, ma senza consumer reali** (verificato su tutto l'albero + figli, `'fittedCaption'` non aveva ancora un caller reale): `ImageCanvasOptions.foregroundAlign` rimosso (introdotto e già superato nello stesso giro, l'approccio "contain centrato/ancorato" non esiste più). `FittedCaptionOptions.minImageRatio` sostituito da `maxImageRatio` (semantica opposta: non più una quota minima di immagine da lasciare visibile in un canvas condiviso, ma un tetto massimo alla zona immagine, ora indipendente). `imgOpts` per `'fittedCaption'` accetta solo `width`/`backdropColor` (`background`/`foreground`/`fit`/`insetHeightRatio` non si applicano più: l'unico modo in cui questo stile mostra un'immagine, ora, è questo). Rimosso anche `ImgBuilderService.fitCaptionHeight` (pubblico ma senza consumer esterni, mai documentato in questo README): la sua logica non serve più a `'fittedCaption'`, che misura la fascia testo per conto proprio.
- Verificato: `tsc --noEmit` pulito sul frontend del template; batteria di rendering dal vivo in browser su 7 rapporti immagine (da 21:9 a 9:16) × 3 lunghezze di testo (corto/medio/lungo, con e senza sottotitolo) — 21 combinazioni, zero errori, testo mai troncato, nessuna immagine deformata o sfocata; sanity check su `style: 'plain'` (nessuna immagine coinvolta) per escludere regressioni sugli stili che non passano da questo percorso.

### `ImgBuilderService`: un solo `buildCanvas`/`buildBlob`/`buildFile` per stile — e `'fittedCaption'`, mai più ellissi sul testo generato

Partito da un problema di Dominio (Br1Gaming: senza sapere a priori quanto testo arriverà da un generatore, l'ellissi di troncamento del comportamento di base è inaccettabile — meglio far crescere il canvas) risolto lì con un servizio di progetto a parte (`ShareCardService`) che duplicava a mano un dettaglio interno dell'Engine (il tetto "60% di canvasH" di `buildCaption`) e ri-misurava il testo su un canvas temporaneo indipendente con un margine di sicurezza per assorbire lo scarto tra le due misure.

Portata nell'Engine, la stessa capacità è passata per due forme prima di questa: prima un flag `autoFit` su `buildCanvasWithCaption` (stesso metodo, due comportamenti secondo il flag — un'eccezione al resto del file, dove ogni stile di overlay è già un metodo a sé: `buildCanvasWithPill` accanto a `buildCanvasWithCaption`, mai un flag `style` su un metodo unico), poi un metodo a sé (`buildCanvasWithFittedCaption`) coerente con quel pattern ma che portava a 12 metodi pubblici quasi identici (4 stili × canvas/blob/file, la parte blob/file 100% boilerplate ripetuto ad ogni stile). Fermata qui:

- **Breaking**: `buildCanvas`/`buildBlob`/`buildFile` prendono ora un solo argomento `spec: ImgBuildSpec`, un discriminated union su `style: 'plain' | 'pill' | 'caption' | 'fittedCaption'` — non più `buildCanvas(text, opts)` ma `buildCanvas({ style: 'plain', text, opts })`. `buildCanvasWithPill`/`buildBlobWithPill`/`buildFileWithPill`/`buildCanvasWithCaption`/`buildBlobWithCaption`/`buildFileWithCaption` **rimossi**: stesso risultato con `buildCanvas({ style: 'pill'|'caption', ... })`. Nessun figlio usava ancora `...WithPill`/`buildBlobWith*`/`buildFileWith*` al momento di questo cambio (verificato su tutto l'albero + tutti i figli): la migrazione tocca un solo call site reale, il modulo passa da 12 metodi pubblici quasi identici a 3 (`buildCanvas`/`buildBlob`/`buildFile`) più le implementazioni per stile, ora private.
- Nuovo stile `'fittedCaption'`: come `'caption'`, ma calcola da sé altezza canvas e `maxLines` perché `text`/`subtitle` entrino SEMPRE per intero, mai troncati con ellissi (`imgOpts.height`, se presente, ignorato). Il canvas può divergere dal rapporto naturale dell'immagine: `background`/`foreground` diventano `'blurred'`/`'contain'` di default (sovrascrivibili) perché l'immagine di base non venga mai ritagliata dal `'cover'` di base. Nuova opzione `minImageRatio` (default 0.15) per lasciare comunque visibile una quota minima di immagine sopra la fascia di testo.
- Nuovo `ImgBuilderService.fitCaptionHeight` (statico, puro, SSR-safe): passa per `fitTextBlocks` (altezza infinita, scala fissa a 1) invece di ricalcolare `blockHeight` a mano — stesso identico percorso che usa `buildCaption` per il blocco titolo, sincronizzati per costruzione invece che per copia-incolla della formula. Nessun margine di sicurezza: chi chiama `'fittedCaption'` misura con un `ctx` temporaneo ma con lo stesso font che disegnerà poi il risultato finale, e `ctx.measureText` non dipende dalle dimensioni del canvas, quindi la misura è già esatta.
- Verificato: `tsc --noEmit` pulito; verifica isolata della sola logica pura (`wrapText`/`fitTextBlocks`/`fitCaptionHeight`/`buildCaption`, nessun DOM) su tre lunghezze di testo crescenti — nessuna ellissi, `canvasH` cresce monotono; verifica dal vivo in browser di tutti e quattro gli `style` via `ImgBuilderService` iniettato — nessun errore, dimensioni attese per ciascuno.

### CSP: stili scartati in silenzio su bootstrap client-only e import "nudi" — nonce propagato, workaround WebKit

Portati dal Dominio di due figli (Br1Gaming, agnese) dopo che ciascuno aveva trovato lo stesso problema da un lato diverso: Angular applica il nonce CSP agli `<style>` di encapsulation solo quando li crea lui **e** solo quando `CSP_NONCE` è iniettabile — cosa che non succede né sul bootstrap che avviene interamente nel browser (rotte `RenderMode.Client`, jolly `/error/**`, pagine `requiresAuth`, navigazioni client-side successive a un componente lazy), né per pacchetti terzi che iniettano CSS via `<style>` scritto a mano (senza nonce). In entrambi i casi il browser scarta l'elemento in silenzio sotto `style-src-elem 'nonce-...'`: niente errore in console, solo UI rotta (modali SweetAlert2 in fondo alla pagina invece che in overlay, contrasto navbar sotto soglia AA nelle pagine client-only).

- Nuovo `injectCspNonceIntoAppRoot` (`server/csp.ts`): Transform che inietta `ngCspNonce="<nonce>"` sul tag `<app-root` mentre la risposta scorre in streaming, così anche il bootstrap client-only trova un nonce valido (letto da Angular via il fallback di default di `CSP_NONCE`). `server.ts` lo applica allo stream SSR quando è presente un nonce.
- `theme.service.ts`: `_ensureCustomFontFace` crea il proprio `<style>` via `createElement` (non Renderer2, quindi fuori dall'auto-nonce di Angular) — ora inietta esplicitamente il nonce da `CSP_NONCE` (opzionale, nessun cambiamento quando non c'è un contesto CSP).
- `_bootstrap-theme.scss`: `--bs-navbar-brand-color`/`--bs-navbar-brand-hover-color` sovrascritti in `.navbar.theme-bg` a livello di CSS globale (non scoped component-style) — rete di sicurezza per le pagine client-only dove lo scoped style di Bootstrap verrebbe comunque scartato: contrasto garantito anche lì.
- `notification.service.ts`: l'import bare `sweetalert2` (`dist/sweetalert2.all.js`) inietta il proprio CSS base via `<style>` **senza nonce** — scartato in silenzio, la modale perdeva `position:fixed` e appariva in fondo alla pagina. Si importa ora `sweetalert2/dist/sweetalert2.esm.js` (stesso JS, niente auto-injection) e il CSS base va staticamente in `angular.json` → `styles` (nuovo `sweetalert2-esm.d.ts` per i tipi, assenti su quell'entry point).
- Non breaking: nessun contratto di Dominio cambia. Un figlio con questa stessa classe di sintomi (stili scoped che spariscono solo su rotte client-only, o modali/dropdown di librerie terze fuori posto) la eredita gratis al merge.
- **Workaround WebKit iOS valutato e scartato**: un fix distinto per elementi `position:fixed` comparsi dopo il primo paint (banner cookie, modale SweetAlert2), trovato nello stesso giro di debug di un figlio, era stato tenuto fuori di proposito (`patches/webkit-fixed-position-reflow.patch`, mai applicato) perché non era chiaro se fosse un bug di compositing separato o solo un altro sintomo del bug CSP sopra. Verificato su device reale dopo questo fix: il sintomo non si ripresenta, era davvero solo quello — patch rimossa dal repo, nessun workaround aggiuntivo necessario.
- Verificato: `tsc --noEmit` pulito sul frontend del template.

### `backend.csproj`: `data/*.md` ora copiati in `/publish` (non solo i `.json`)

Portato dal Dominio di un figlio (agnese) che ci era incappato con dei markdown di contenuto sotto `data/`. `data/*.json` è già un item `Content` di default (SDK `Sdk.Web`), quindi `<Content Update="data\**\*">` gli basta — ma un `.md` non lo è: l'SDK lo classifica `None` di default, quindi quello stesso `<Content Update>` non trovava nulla su cui operare e restava un no-op silenzioso (verificato con `dotnet msbuild -getItem:None`). Il sintomo compariva solo nell'immagine Docker (assente da `/publish`), non in `dotnet run` locale dove `ContentRootPath` coincide con l'albero sorgente — da qui il ritardo prima di notarlo.

- Aggiunto `<None Update="data\**\*" CopyToOutputDirectory="PreserveNewest" />` accanto al `<Content Update>` esistente: copre l'item type che i `.md` hanno davvero. No-op per i figli che sotto `data/` hanno solo `.json`.
- Non breaking, additivo.

### Permissions-Policy: estensione dichiarativa via `security-headers.override.json`

Il fix precedente (hash-check su `security-headers.json` + `security-headers.override.json` per la CSP) copriva solo metà del problema: la stessa `_nota` che sanciva l'override manuale della CSP sanciva anche quello della `Permissions-Policy` (es. `geolocation=(self)` per una pagina con mappa/GPS), ma il meccanismo nuovo non aveva un equivalente per quella — un figlio che ne avesse bisogno restava senza alternativa se non tornare a editare il file a mano, vanificando l'hash-check.

- `security-headers.override.json` supporta ora anche una sezione `permissionsPolicy` (accanto a `csp`): ogni chiave è una feature (es. `geolocation`, `camera`, `microphone`), i valori vengono **aggiunti** — mai sostituiti — a quelli già presenti nel template (`extendPermissionsPolicy`, nuovo `server/permissions-policy.ts`, stesso design di `csp.ts`).
- `security-headers.json`: `_nota` aggiornata per menzionare anche questo percorso; il contenuto cambia (solo testo) quindi `EXPECTED_TEMPLATE_SHA256` in `security-headers.ts` è stato ricalcolato — un figlio già allineato al template precedente vedrà un conflitto sha256 al prossimo merge finché non aggiorna anche questo file dal merge stesso.
- `frontend/README.md` nuova sezione §"Estendere la Permissions-Policy" accanto a §"Estendere la CSP".
- Verificato: build di produzione frontend pulita, type-check incluso.

### Ripristinato (di nuovo) il fail-closed sulle credenziali demo in Production

Revisione a più angoli (correttezza, comportamento rimosso, tracciamento cross-file) sul diff pendente prima del merge: il blocco che rifiuta in Production il login con le credenziali demo del template (`admin`/`Password1!`) era di nuovo assente da `AccountService.ValidateCredentialsAsync` — stessa regressione già trovata e corretta in una review precedente (vedi voce più sotto), con lo stesso segnale a tradirla: `_env` tornato un campo scritto e mai più letto.

- Ripristinato il blocco `if (_env.IsProduction() && validUsername == "admin" && validPassword == "Password1!") throw new UnauthorizedException();`, identico alla correzione precedente.
- A differenza della volta scorsa, presa in review prima del merge: nessuna finestra di esposizione reale in questo giro, ma la stessa classe di errore ripresentatasi due volte in poco tempo.
- **Causa radice della rimozione, trovata a posteriori**: `backend/Properties/launchSettings.json` non impostava mai `ASPNETCORE_ENVIRONMENT` — senza quella variabile .NET ricade su `Production` di default (non su `Development`), quindi sia `dotnet run` sia il debug da Visual Studio avviavano il backend già "in produzione", e il fail-closed rifiutava il login demo anche con la password corretta. Non un problema del controllo, ma dell'ambiente locale: chi lo aveva tolto stava probabilmente solo cercando di far funzionare il login in sviluppo. Aggiunto `"ASPNETCORE_ENVIRONMENT": "Development"` al profilo `backend` di `launchSettings.json`: ora il login demo funziona in locale (`dotnet run`/Visual Studio) e resta bloccato nella vera Production (Docker, `ASPNETCORE_ENVIRONMENT=Production` fissato nel `Dockerfile`).
- Verificato: `dotnet build` backend (0 warning, 0 errori).

### CSP: `security-headers.json` intoccabile — hash-check all'avvio, `security-headers.override.json` per le estensioni

L'unica modifica di progetto attesa in `security-headers.json` era, per esplicita `_nota` del file, l'estensione della CSP (es. whitelistare Mapbox o Google Consent Mode) — ma editare a mano un file "del template, si aggiorna col merge" è esattamente il tipo di divergenza silenziosa che quella nota avrebbe dovuto prevenire: al primo merge dall'upstream l'edit locale va perso o in conflitto, senza che nessuno se ne accorga finché la CSP in produzione non si comporta in modo inatteso. In parallelo, `style-src` porta `'unsafe-inline'` (Angular usa `[style.x]` bindings ovunque, i nonce non lo coprono) senza modo di sapere, prima di provare a toglierlo, cosa si romperebbe davvero.

- Il Node SSR verifica ora lo sha256 di `security-headers.json` all'avvio (`EXPECTED_TEMPLATE_SHA256` in `security-headers.ts`) e si rifiuta di partire se il contenuto su disco non combacia — il file diventa così davvero intoccabile, non solo per convenzione documentata.
- Le estensioni CSP di progetto vanno ora in un nuovo `security-headers.override.json` alla radice (committabile, non un segreto, mai toccato dal template): un oggetto `{ csp: { direttiva: [sorgenti...] } }`, le cui sorgenti vengono **aggiunte** — mai sostituite — a quelle già presenti nel template (`extendCsp`, nuovo `server/csp.ts`). Stessa logica di ricerca (env var → cwd → `../cwd`) degli altri file di config; assente di default, nessuna estensione.
- `docker-compose.yml`/`App.sln` aggiornati per montare/listare il nuovo file; `AGENTS.md` §"Google Consent Mode v2" e `frontend/README.md` §"Estendere la CSP" riscritti per la nuova procedura.
- **Breaking per ogni figlio che aveva già esteso `security-headers.json` a mano** (es. Mapbox, Google Consent Mode): al merge, il Node SSR si rifiuta di avviarsi (hash non combaciante). Migrazione: sposta le direttive aggiunte in `security-headers.override.json` nella nuova forma a oggetto, poi ripristina `security-headers.json` alla versione del template.
- Verificato: `dotnet build` backend pulito; build di produzione frontend (type-check incluso), lint, i18n-check e dipendenze circolari puliti; nuovo `site-builder-check.sh` verde (hash incluso).

### `X-Request-Id`: correlazione SSR ↔ backend

Un bug che attraversa SSR e backend (es. un 500 dal proxy `/api`) non aveva un modo di collegare la riga di log Node con quella .NET della stessa richiesta, se non incrociando i timestamp a mano.

- Ogni richiesta SSR riceve ora un `X-Request-Id` (riusato dal reverse proxy a monte se presente e ben formato — alfanumerico + `.-_`, max 128 caratteri — altrimenti generato con `randomUUID()`), riflesso in risposta e propagato al backend dal proxy `/api/*`.
- Il backend lo promuove a `TraceIdentifier` (nuovo middleware, per primo nella pipeline — tabella aggiornata in `backend/README.md` §"Ordine della pipeline HTTP") e lo aggiunge a ogni `ProblemDetails` via `CustomizeProblemDetails`. Un log SSR e un log .NET della stessa richiesta condividono così lo stesso id.
- Verificato: `dotnet build` backend pulito; build di produzione frontend pulita.

### `security.txt`: da file generato al build a endpoint runtime (RFC 9116)

Stesso limite architetturale già risolto per `sitemap.xml`: `security.txt` era generato una volta al build da `generate-statics.ts`, con `Contact` fisso sull'URL del sito — un dato di identità (email/telefono), non di build, che restava disallineato finché non si rifaceva un build.

- `public/security.txt` non è più generato: `/.well-known/security.txt` è ora un endpoint (`routes/dynamic-security-txt.ts`), che legge `Contact` da `GET /identity` a ogni richiesta — nessuna cache, traffico atteso basso (crawler di sicurezza, non utenti).
- Nessun contatto configurato in identità (email/telefono assenti) → 404: un security.txt senza un modo reale di raggiungere qualcuno sarebbe peggio che non pubblicarlo.
- Verificato: build di produzione frontend pulita.

### Breadcrumb: nuovo componente UI + `BreadcrumbList` JSON-LD condiviso

Il JSON-LD emetteva già un `BreadcrumbList` per ogni pagina non-root, ma non esisteva alcun breadcrumb visibile nella UI — due gerarchie che avrebbero rischiato di divergere se implementate separatamente.

- Nuovo `BreadcrumbService` (`services/breadcrumb.ts`): risale l'albero di `ContestoSito.pages` dal `PageType` corrente, con un fallback per rotte piatte con slash nel path (avvisa in dev se un prefisso resta senza pagina dichiarata corrispondente). `resolveBreadcrumb` (opzionale, `site.ts`) permette di sovrascrivere il trail per un `PageType` specifico.
- Nuovo `app-breadcrumb` (`components/breadcrumb/`), montato nello shell (`app.component.html`): visibilità di default "intelligente" (compare da solo solo oltre due livelli reali), gate su un nuovo `showBreadcrumb` — stesso pattern di `showNav`/`showFooter`: **globale** (`site.ts`) prima, **per-pagina** (`layout.showBreadcrumb`) poi, mai il contrario.
- Adapter condiviso `toJsonLdTrail` (`services/breadcrumb-jsonld.ts`): stesso trail alla base sia della UI sia del `BreadcrumbList` JSON-LD in `PageMetaService`, le due gerarchie non possono più divergere.
- Nuove chiavi i18n `breadcrumbNav`/`breadcrumbHome` (`basic.*.json`, Engine).
- Verificato: build di produzione frontend (type-check incluso), lint, i18n-check e dipendenze circolari puliti.

### Upload multiplo di file (`[multiple]`, `ApiService.uploadBlobs`)

`UploadFormComponent` accettava un solo file per selezione; un progetto che vuole caricare una galleria doveva reimplementare da zero drag-and-drop e validazione per il caso multiplo.

- `UploadFormComponent`: nuovo input `[multiple]` (default `false`, comportamento singolo invariato); emette ora sempre `filesConfirmed`/`filesSelected` (`File[]`, anche con un solo file) al posto di `fileConfirmed`/`fileSelected` (`File`).
- Nuovo `labels` (`UploadFormLabels`, opzionale): override dei testi del form campo per campo, senza toccare i cataloghi i18n.
- Nuovo `ApiService.uploadBlobs(files)`: carica in sequenza (l'endpoint `/blob/up` accetta un `IFormFile` alla volta) e restituisce gli slug nello stesso ordine di `files`; un fallimento a metà propaga l'errore senza rollback dei file già caricati (nessuna DELETE esposta oggi su `/blob`).
- **Breaking per ogni consumer di `app-upload-form`:** `(fileConfirmed)`/`(fileSelected)` non esistono più, vanno rinominati in `(filesConfirmed)`/`(filesSelected)` e il gestore adattato a un array (`[file] = files` per il caso singolo).
- Verificato: build di produzione frontend (type-check incluso), lint, i18n-check puliti.

### Cache server-side per il resize on-demand dei blob (`BoundedByteCache`)

`GET /blob/{slug}?webopt=true` rifaceva decode+resize+encode SkiaSharp a ogni richiesta non già coperta dall'ETag/304 del client — cioè per il primo visitatore di ogni slug, e per ogni client dietro una cache condivisa che non rispetta `Cache-Control`.

- Nuovo `BoundedByteCache` (`Engine/BoundedByteCache.cs`): `MemoryCache` in-process dedicata, chiave = `slug`, popolata al primo miss e servita as-is sui successivi. Separata dalla `IMemoryCache` condivisa (JSON di config): un `byte[]` di immagine è ordini di grandezza più pesante, con un proprio `SizeLimit` (`BLOB_WEBOPT_CACHE_MAX_MB`, default 500 MB — nuova variabile d'ambiente, vedi `DOCKER_README.md`); superato il limite, eviction automatica.
- Coalescing sulle richieste concorrenti allo stesso slug non ancora in cache: `GetOrCreateAsync` tiene un `Lazy<Task<byte[]>>` per chiave, non il `Task` nudo — trovato in review che `ConcurrentDictionary.GetOrAdd` da solo non garantisce l'esecuzione singola del proprio value-factory sotto contesa: con un `Task` nudo, due richieste arrivate nella stessa finestra di miss avrebbero potuto avviare due resize in parallelo invece di condividerne uno, contraddicendo la garanzia di coalescing documentata a fianco.
- `BlobController.Get` ora `async`, legge/scrive la cache attorno a `ResizeImageForWeb`.
- Verificato: `dotnet build` backend pulito (0 warning, 0 errori).

### `og:image`: layout ridisegnato secondo le linee guida social 2026

- Card testuale e variante con immagine condividono ora una disciplina comune: favicon piccola in alto a sinistra come marchio d'identità **senza** il nome app ripetuto accanto (i crawler social lo mostrano già nel proprio chrome UI — ripeterlo nell'immagine è ridondante), safe-zone di 80px, headline pesante nei due terzi superiori, subline opzionale troncata a una riga.
- Sfondo della card testuale rinforzato a contrasto WCAG AAA contro il testo overlay (`ImgBuilderService.strongFillColor`), non più il colore brand nudo.
- `sitePalette`/`strongBgColor` (`og-preview.ts`) calcolati una volta al load del modulo invece che a ogni richiesta, incluse quelle servite dalla cache su disco.
- Verificato: build di produzione frontend (type-check incluso) pulita.

### JSON-LD: campi opzionali dell'identità dietro un flag esplicito per campo

Il nodo brand (`Organization`/`Person`) del JSON-LD includeva sempre `address`/`contactPoint` (email, telefono) se presenti in `identity.json` — dati potenzialmente personali, esposti in un formato pensato apposta per essere estratto in automatico da bot di scraping, non solo dai crawler dei motori di ricerca.

- Nuovo `jsonld` (`site.ts`, `{ email, telefono, indirizzo, partitaIva, codiceFiscale }`): un flag per campo, default `false` — eccetto `partitaIva` (`true`): identificativo puramente numerico, verificabile pubblicamente su VIES a prescindere, l'unico che Google raccomanda esplicitamente. `codiceFiscale` resta `false` di default: per una ditta individuale codifica data e luogo di nascita della persona fisica dietro l'attività, e l'Engine non sa distinguere quel caso da una vera società.
- `legalName`/`sameAs` non sono in questa lista: escono comunque identici da `name` (sempre presente) o sono URL già pubblicati altrove (footer) — un flag lì non nasconderebbe nulla.
- Footer e pagine legali (`identity-render`) restano sempre visibili se i campi di `identity` sono valorizzati, **indipendentemente** da questi flag: riguardano solo l'esposizione nel JSON-LD pubblico.
- Verificato: `dotnet build` backend pulito; build di produzione frontend pulita.

### Audit live (Pa11y + Lighthouse) consolidati in un solo script, campionati per componente dinamico

`a11y-test.sh` e `lighthouse-test.sh` giravano come due script separati con `continue-on-error` in CI (per farli girare entrambi anche se uno falliva) e un campione unico su tutte le pagine dinamiche mescolate insieme — un `pageType` con molte entità avrebbe "rubato" campione a uno con poche.

- I due script sono sostituiti da un solo `live-test.sh` + `live-audit.mjs`: un browser Puppeteer condiviso, fail-closed nativo (niente più `continue-on-error` a livello di step CI per farli girare entrambi comunque).
- Nuovo `GET /internal/dynamic-audit-paths` (`dynamic-sitemap.ts`): le pagine `dynamicParams` raggruppate per `pageType`, sola lingua di default. `live-audit.mjs`/`discover-audit-paths.cjs` campionano **ogni gruppo indipendentemente** (Pa11y fino a 100 istanze per gruppo, Lighthouse fino a 5 — seriale e costoso per pagina, un campione più piccolo basta perché le istanze di uno stesso `pageType` condividono template).
- Gli audit live restano alla sola lingua di default (nuova invariante verificata in CI, sotto): le varianti-lingua di una stessa pagina condividono template e markup, un audit strutturale/di performance darebbe lo stesso esito in ogni lingua.
- Nuovo `site-builder-check.sh` (`scripts/checks/site-builder-invariants.ts`): verifica in CI, senza alzare un server, che `auditPaths` non includa varianti non-default né duplicati, che la sitemap copra ogni lingua configurata, e l'hash di `security-headers.json` — un fallimento qui è un difetto dell'Engine da scoprire prima del deploy, non durante.
- `pa11y.json`: aggiunti i runner `axe`+`htmlcs` (prima solo il default); `lighthouse.json` non porta più la propria categoria `accessibility` (80), ridondante con la copertura WCAG di pa11y.
- `/health` rinomina `a11yPaths` → `auditPaths` (alimenta anche Lighthouse, non solo l'accessibilità) e aggiunge `imageCache` (contatori hit/miss della cache disco di `/cdn-cgi/asset`/`/cdn-cgi/preview`).
- **Breaking per ogni script/tool esterno che chiamava `a11y-test.sh`/`lighthouse-test.sh` o leggeva `a11yPaths` da `/health`:** rinominati rispettivamente in `live-test.sh` e `auditPaths`.
- Verificato: `site-builder-check.sh` verde in locale (9 auditPaths, sitemap su 2 lingue, hash security-headers corretto); build di produzione frontend pulita.

### CI: Job Summary su GitHub Actions, CodeQL, cache Docker per i test live

- Nuovo `scripts/lib/gh-summary.sh` (`gh_summary_append`): scrive nel Job Summary di GitHub Actions invece di lasciare l'esito (pacchetti vulnerabili, secret scanning) sepolto nel log dello step — no-op fuori da GitHub Actions.
- Nuovo workflow separato `CodeQL.yml`: analisi statica di sicurezza (SAST) su frontend e backend, a ogni push/PR e settimanalmente. A sé (non nel workflow di test principale) apposta: nessun file di test coinvolto, zero rischio di rompersi quando un figlio sostituisce la demo.
- Il job `live-tests` pre-scalda la cache Docker (buildx, cache GitHub Actions) di backend e frontend in parallelo prima di alzare lo stack — gli step successivi partono da immagini già pronte invece di ricostruirle.
- Azioni GitHub bumpate (`checkout`/`setup-dotnet` v4→v5, `setup-node` v4→v6).
- Verificato: sintassi YAML validata.

### Fix: colore dei link in un subtheme Bootstrap nidificato ricadeva sul blu di stock

`--bs-link-color`/`--bs-link-hover-color` (hex) erano ponte-ate nel subtheme bridge, ma Bootstrap usa davvero le varianti `-rgb` per il colore effettivo dei link (`a { color: rgba(var(--bs-link-color-rgb), ...) }`) e per il loro hover — senza quelle, un subtheme `[data-bs-theme]` nidificato (es. pannello forzato in chiaro dentro una pagina scura) ricadeva silenziosamente sul blu di default di Bootstrap (`#0d6efd`) invece del colore brand.

- Nuove `--colorLinkRgbLt`/`Dk` e `--colorLinkHoverRgbLt`/`Dk` (triplette RGB, `ThemeService`), ponte-ate anche loro nella mixin `theme-bridge` (`_lib.scss`) come `--bs-link-color-rgb`/`--bs-link-hover-color-rgb`.
- Nuovi `ThemeService.colorSecondary`/`.colorSecondaryText` (signal): variante muted del brand, esposti come le altre variabili di palette.
- Verificato: build di produzione frontend pulita.

### Fix: bootstrap dell'app fallito → schermata di errore minimale, non pagina bianca

Se `bootstrapApplication` fallisce (es. un `appInitializer` che lancia), l'albero dei componenti Angular non esiste mai — quindi nemmeno `ErrorComponent`/il router: `<app-root>` restava vuoto, senza alcun feedback per l'utente.

- `main.ts`: il `.catch` di `bootstrapApplication` ora renderizza un messaggio minimale via `document.body.innerHTML` — markup puro, senza dipendere da `TranslateService` (che può essere proprio la causa del fallimento) né da Angular, che qui non è mai partito. Stile via classi Bootstrap (già nel bundle CSS) per restare coerente col tema chiaro/scuro impostato da `theme-init.js` prima di questo script. Bilingue (IT/EN) su `navigator.language`, non su `TranslateService`.
- Verificato: build di produzione frontend pulita.

### `setup.mjs` (eject): rimozione della demo via marcatori, non più pattern-matching testuale

`ejectDemo()` rimuoveva i blocchi demo di `Program.cs`/`api.service.ts` cercando la stringa esatta di codice/commenti da cancellare: un refactoring successivo di quel codice (rinominare una variabile, riformattare un commento) rompeva silenziosamente l'eject senza che nessun test se ne accorgesse finché qualcuno non lo eseguiva davvero.

- Nuovi marcatori `// <DEMO_BLOCK_START>`/`// <DEMO_BLOCK_END>` attorno al codice demo in `Program.cs` e `api.service.ts`: `ejectDemo()` rimuove tutto ciò che sta fra i due marcatori con una singola regex, indipendente dal contenuto esatto. Un avviso esplicito (non un errore fatale) se i marcatori non si trovano più, invece di un eject silenziosamente incompleto.
- Verificato: `dotnet build` backend pulito; build di produzione frontend pulita.

### Menu header/footer: da `site.ts` (build-time) a `nav.ts` (dato, risolto a runtime)

`headerNav`/`footerNav` vivevano dentro `buildSite()`, eseguiti una volta sola, in modo sincrono, al caricamento del modulo — insieme a `PageType`/`pageMap`/`routes`, che DEVONO restare così (Angular vuole `routes` statico al bootstrap). Ma quali voci mostrare in header/footer, in che ordine, con che etichetta, non è struttura del sito: è un dato, potenzialmente diverso per utente loggato o gestito da un pannello admin — e la forma sincrona non lasciava spazio per collegarlo a un'API.

- `SiteDefinition.headerNav`/`footerNav` **rimossi**. Il menu si dichiara ora in un nuovo file `frontend/src/app/nav.ts` (parallelo ad `app.pages.ts`), come `ShellNavResolver` (tipo esportato da nuovo `core/engine/shell-nav.ts`): stesso builder `addPage`/`addLink`/`addGroup` di prima, ma la callback può essere `async` — un progetto che vuole un menu dipendente da un'API scrive una callback che fa `await` (fetch, `inject(ApiService)` dentro la callback compreso) e usa `addPage(pageType, { params, label })` per un'etichetta libera per istanza (es. "preferiti" con lo stesso `PageType` e `:slug` diversi, un nome prodotto al posto del titolo generico della pagina). `addLink` resta per URL esterni (avviso in dev-mode se usato con un path interno).
- Nuovo `ShellNavService` (Engine, `providedIn: 'root'`): risolve `header`/`footer` UNA volta sola, condivisa da `NavbarComponent` e `FooterComponent` (prima erano due letture indipendenti della stessa `Map` precalcolata — con un resolver che può chiamare un'API, farlo due volte sarebbe stato sbagliato). Il resolver effettivo arriva da un nuovo token `SHELL_NAV_RESOLVER`, fornito da `nav.ts` in `app.config.ts` (default Engine: nessuna voce, innocuo se non fornito — stesso pattern di `LEGAL_FILE_READER`).
- Risoluzione attesa da un `provideAppInitializer` (bootstrap, sia SSR che browser) **prima** che qualunque componente si costruisca: `NavbarComponent` legge il menu anche in un field initializer sincrono (`altroDropdownIndex`), deve già essere pronto al primo render. Cambio lingua (client): ri-risolve in automatico, reattivo. `TransferState` evita il doppio fetch fra SSR e idratazione (stesso pattern di `LOCALE_CONFIG`).
- Verificato end-to-end: un resolver `async` di prova (footer coi primi 10 social presi da un vero endpoint via `inject(ApiService)`) ha funzionato al primo colpo in Docker, nessun crash, nessun doppio fetch — poi ripristinato alla dichiarazione statica di demo.
- **Breaking per ogni figlio con `headerNav`/`footerNav` in `site.ts`:** al merge, `buildSite({ headerNav: ..., footerNav: ... })` non compila più (proprietà sconosciute). Migrazione: sposta il corpo delle due callback in un nuovo `nav.ts` come `ShellNavResolver.header`/`.footer` (stessa sintassi `addPage`/`addLink`/`addGroup`, invariata), collega il resolver in `app.config.ts` con `{ provide: SHELL_NAV_RESOLVER, useValue: navResolver }`. `setup.mjs` (eject) aggiornato di conseguenza: scrive anche uno scheletro `nav.ts` vuoto.
- **Fix collaterale trovato testando in Docker**: `NavbarComponent.recomputeOverflow()` chiamava `isDesktopViewport()` (solo-browser per contratto) da un `effect()` mai guardato per SSR — prima "vinceva la gara" con la serializzazione della risposta, il ritardo del nuovo `provideAppInitializer` gli ha dato il tempo di scattare in SSR, `ReferenceError: window is not defined`, l'intero render andava in crash. Aggiunta la guardia `isPlatformBrowser` che il resto dei componenti già usava per lo stesso motivo.
- **Fix collaterale nel setup.mjs (eject)**: lo scheletro minimo generato aveva già due gap indipendenti da questa modifica, trovati testando l'eject end-to-end (build su copia scartabile): un blocco che ripuliva un `case Social` in un `content.resolver.ts` che non esiste più a quel path da una sessione precedente (spostato in Engine, rimosso), e nessuna cancellazione di `app.pages.ts`/`pages/che-faccio` — dopo l'eject, `app.pages.ts` restava con un import morto verso `./social/social.component` (cancellato), build rotta. Aggiunta anche la riscrittura di `pages/policy/legal.pages.ts` a scheletro vuoto (già presente come gap scorrelato): senza, il `PageType` ristretto del nuovo `site.ts` minimale non tornava più coi suoi `pageType` letterali.
- Verificato: build di produzione frontend (type-check incluso), lint, i18n-check e circular-deps-check puliti; `dotnet build` backend pulito; eject (`setup.mjs`) testato end-to-end su una copia scartabile del repo, build pulita fino in fondo.

### `sitemap.xml`: da file generato al build a endpoint runtime, con pagine dinamiche (`dynamicParams`)

Il builder poteva enumerare solo le pagine dichiarate staticamente in `site.ts`: una rotta parametrica con un solo `PageType`/componente per N elementi di un catalogo backend (es. `/prodotti/:slug`) non aveva mai un momento di build in cui elencare gli slug reali, e restava fuori da `sitemap.xml` — un limite architetturale noto, non solo un buco di copertura.

- `public/sitemap.xml` **non è più generato da `generate-statics.ts`**: `sitemap.xml` è ora un endpoint (`GET /sitemap.xml`, `server/routes/dynamic-sitemap.ts`), montato nel Node SSR prima dello static handler. Stessi calcoli di prima (ora in `services/sitemap-xml.ts`, condiviso) più l'espansione delle pagine con `dynamicParams` dichiarato (nuovo campo opzionale di `LeafPageInput`: una funzione che recupera dal backend l'albero `SlugNode[]` degli slug accettati per una rotta con `:segmenti`).
- Cache in-process con TTL (default 7 giorni, `SITEMAP_CACHE_TTL_MS`) invalidata on-demand dal backend: nuovo `SitemapNotifier` (Engine, backend) fa un `POST /internal/revalidate-sitemap` dopo una scrittura su un catalogo `dynamicParams` — un figlio lo richiama con `Sitemap.NotifyChangedAsync()` dai propri controller (proprietà ambient su `EngineApiController`, stesso schema di `Delivery`/`Crypto`). Spento finché `Frontend.Origin` non è configurato (nuova `FrontendOptions`, sezione `Frontend` di `global-settings.json`); `docker-compose.yml` del template la valorizza già (`Frontend__Origin=http://frontend:3000`).
- `<priority>`/`<changefreq>` **rimossi**: Google li ignora da anni, restavano solo peso morto. `<lastmod>` non fa più fallback su `project.lastModified` (una data identica su ogni URL, segnale che Google finisce per ignorare come inattendibile): ora è emesso solo dove verificabile per-entità (`SlugNode.lastModified` sul nodo foglia di una pagina dinamica) e **omesso** altrove — anche per le pagine statiche, che prima lo portavano sempre.
- **Breaking, solo se l'infrastruttura di deploy assume `sitemap.xml` come file statico**: un reverse proxy/CDN con una regola dedicata per servire `/sitemap.xml` direttamente da `public/` (bypassando il Node SSR), o una cache "immutabile" su tutto `public/**`, smette di funzionare — il file non esiste più, la richiesta va al Node SSR. Il template stesso non ha questo problema (`public/` non è mai stata esposta direttamente, sempre servita dal Node SSR), ma un figlio con un'infrastruttura di deploy personalizzata va verificato.
- Verificato: `dotnet build` backend (0 warning, 0 errori); build di produzione frontend (type-check incluso), lint, i18n-check e circular-deps-check puliti.

### `ContentResolver`: switch centralizzato sostituito da `contentLoader` per pagina

`ContentResolver.loadResolved()` era un file di Dominio "a contratto fisso": ogni pagina con dati SEO-critici al primo render richiedeva un nuovo `case` nel suo switch — un file unico che ogni figlio doveva estendere a mano, e che l'Engine importava per path/nome nonostante vivesse nel Dominio (l'unica voce di quel tipo nell'elenco "Dominio a contratto fisso").

- `contentLoader` (nuovo campo opzionale di `LeafPageInput`, stesso posto di `dynamicParams` in `pages/*.pages.ts`): ogni pagina porta la propria logica di fetch, invece di un `case` in un file condiviso.
- `ContentResolver` è ora generico (zero `PageType` conosciuti, gestisce solo le pagine legali in modo trasversale) e si è **spostato da `pages/content.resolver.ts` (Dominio) a `core/engine/pages/content.resolver.ts` (Engine)** — non è più un file di Dominio "a contratto fisso": rimosso dall'elenco in README.md.
- **Breaking per ogni figlio che ha aggiunto `case` al vecchio switch:** al merge, `pages/content.resolver.ts` del figlio confligge con la rimozione del file (o resta silenziosamente non importato da nulla, se il conflitto si risolve prendendo la versione del template). Migrazione: sposta la logica di ogni `case` in un `contentLoader` sulla rispettiva pagina in `pages/*.pages.ts` — vedi la ricetta in [AGENTS.md](AGENTS.md#aggiungere-una-pagina) e §"Developer Journey" in [frontend/README.md](frontend/README.md).
- Verificato: build di produzione frontend (type-check incluso), i18n-check e circular-deps-check puliti.

### Pagine legali standard: `noindex` di default

Le 5 pagine legali standard (privacy/cookie/termini/note legali/accessibilità) finivano nella sitemap e restavano indicizzabili come una pagina di contenuto qualunque — crawl budget speso su pagine di servizio che non portano traffico di ricerca.

- `buildPolicySection` (`legal/legal-pages.ts`) ora dichiara le pagine legali gestite dall'Engine con `otherSEO: { noindex: true }`: fuori da `sitemap.xml` e marcate `X-Robots-Tag: noindex, nofollow` a runtime, di default.
- **Breaking per i figli già live che le vogliono indicizzate** (raro, ma capita: alcuni preferiscono indicizzare la propria Privacy Policy): al merge, le 5 pagine legali standard spariscono dalla sitemap e diventano `noindex` silenziosamente. Chi le vuole indicizzate dichiara la pagina a mano in `pages` col proprio `PageType` e `otherSEO: { noindex: false }` (override standard: `filterManagedLegalPages` esclude dall'auto-gestione ogni `PageType` già dichiarato dal figlio).
- Verificato: build di produzione frontend (type-check incluso) pulita.

### `path` per-lingua in `site.ts` (URL localizzati non solo prefissati)

Con più lingue configurate, il `path` di una pagina interna era sempre lo stesso segmento sotto ogni prefisso (`/en/chi-siamo`, mai `/en/about-us`) — un limite esplicitamente documentato come "non supportato oggi" in frontend/README.md.

- `BasePageInput.path` accetta ora, oltre alla stringa (comportamento storico, resta il default), un oggetto `{ tagLingua: segmento }` (es. `{ it: 'chi-siamo', en: 'about-us' }`): un segmento diverso per lingua. Una lingua del sito senza una propria chiave ricade sul segmento della lingua di default.
- Nuovo `resolvePagePath()` (`siteBuilder.ts`), unico punto di risoluzione, usato sia da `routing.ts` (rotta Angular reale) sia da `processPages()` (menu/sitemap/hreflang): le due chiamate producono per costruzione lo stesso path per la stessa pagina+lingua.
- Link a una voce concreta di una rotta parametrica (`NavItemOptions.params`/`appPageParams`) e query string separate dal path (`NavItemOptions.queryParams`/`appPageQueryParams`) — necessari per collegare in menu/link una singola entità di una pagina con `dynamicParams` senza ricostruire il path a mano.
- Fix: i tag `<link rel="alternate" hreflang>` che l'Engine emette automaticamente su ogni pagina (`PageMetaService`) risolvevano correttamente le lingue solo per un `PageType` senza `:segmenti` — su una pagina parametrica (es. `/social-feed/instagram`) puntavano al template letterale non risolto (`/social-feed/:slug`), individuato testando `dynamicParams` end-to-end in Docker. Stesso trattamento già applicato a `[appPage]`/`NavbarComponent` (`applyPathParams` sui param di rotta correnti); la logica di merge dei param (root→foglia) è ora condivisa (`mergeRouteParams` in `routing.ts`) invece che duplicata.
- Non breaking: chi non usa la forma a oggetto non nota differenze.
- Verificato: build di produzione frontend (type-check incluso), lint, i18n-check e circular-deps-check puliti; `dotnet build` backend pulito; stack Docker Compose completo (backend+frontend) testato end-to-end con test avversativi su sitemap.xml, hreflang, pagine dinamiche `dynamicParams` e path per-lingua.

### `.text-bg-primary`/`.text-bg-secondary`: testo bianco fisso invece del brand

Bootstrap compila `.text-bg-primary`/`.text-bg-secondary` con `color: #fff !important` fisso (contrastato contro il SUO grigio di default a build-time), ignorando `--colorPrimaryText`/`--colorSecondaryText` che ThemeService calcola apposta per lo sfondo brand runtime — un commento in `_bootstrap-theme.scss` assumeva (erroneamente) che le due cose coincidessero già. Su un brand con secondary chiaro/medio il bianco fisso scende sotto AA (verificato: 2.85:1 nel catalogo Design System di un figlio).

- `.text-bg-primary`/`.text-bg-secondary` ora usano `var(--colorPrimaryText)`/`var(--colorSecondaryText)` invece del bianco fisso di Bootstrap.
- Verificato: build di produzione frontend pulita.

### Catalogo Design System in home, spostato nell'Engine (sopravvive all'eject)

La home demo esercita ogni funzionalità dell'Engine, ma resta pensata per chi legge codice: niente di consultabile da chi valuta l'aspetto di un sito (designer, Art Director) senza login né lettura del sorgente — e comunque, essendo demo Dominio, sarebbe sparito del tutto con `setup.mjs` → eject, insieme al resto.

- Nuovo `app-design-system-gallery` (`core/engine/components/design-system-gallery/`): catalogo visivo sempre presente di colori, tipografia, bottoni, badge, alert e form — nessun gate di login, a differenza delle altre sezioni della home demo.
- Vive nell'Engine e non in `components/shared/**` (che è Dominio) apposta: sopravvive all'eject, `setup.mjs` monta il componente anche nella home minimale del progetto "pulito".
- Le sue stringhe i18n vivono in `basic.{lang}.json` (Engine, mai azzerato) invece che in `addon.{lang}.json` (Dominio, azzerato dall'eject), per lo stesso motivo.
- Verificato: build di produzione frontend (type-check incluso), lint, i18n-check e circular-deps-check puliti.

### Titolo del browser non tradotto sulle pagine d'errore

Le rotte `error/:errorCode` e `**` (routing.ts) impostavano una `title` nativa di Angular (`'erroreGenerico'`), mai passata dal servizio di traduzione: il tab del browser mostrava la chiave i18n grezza invece del testo ("erroreGenerico" anziché "Pagina non trovata | AppName"), a differenza di ogni altra pagina del sito.

- Rimossa la `title` statica dalle due rotte. `ErrorComponent` ora imposta `document.title` da sé (tradotto, stesso formato `"{titolo} | {appName}"` delle altre pagine), riusando il `Title` di `@angular/platform-browser` invece della `PageMetaService` completa (le pagine d'errore sono `noindex`, non serve canonical/OG/structured data).
- Verificato: build di produzione frontend, `/error/404` (wildcard) ed `/error/500` mostrano il titolo tradotto sia in italiano che in inglese.

### Falsi positivi intermittenti nel test di accessibilità (color-contrast in concorrenza)

`a11y-test.sh` con `A11Y_CONCURRENCY` di default (3) segnalava a intermittenza un contrasto ~1.09:1 su elementi di testo della navbar (dropdown di sezione, selettore lingua) — sempre lo stesso rapporto, su una pagina diversa a ogni run, anche in configurazioni dove il colore è verificabilmente corretto.

- Non è un bug dei colori: verificato leggendo `getComputedStyle` dal vivo sugli stessi elementi, in tema chiaro e scuro, senza mai riprodurre il problema. Riproducibile solo dentro pa11y, e solo con 3+ pagine auditate in parallelo nello stesso browser Puppeteer condiviso — con concorrenza 2 il problema non si è più presentato su multiple run ripetute.
- `A11Y_CONCURRENCY` di default abbassato da 3 a 2 in `a11y-test.sh`. Aggiunto anche un piccolo `wait` (400ms) in `pa11y.json` come margine extra dopo il caricamento, indipendente dalla causa reale ma innocuo.
- Verificato: `a11y-test.sh` su 3 progetti (template + 2 figli), più run ripetuti a concorrenza 2, sempre stabile.

### Error reporting via webhook (`IErrorReportingService`)

Un bug in produzione, di norma, lo scopri solo leggendo i log a mano. Serviva un modo per farsi avvisare senza dover installare l'SDK di un vendor specifico (Sentry e simili) solo per quello.

- Nuovo `IErrorReportingService` (`Engine/ErrorReporting/`): un `POST` JSON verso un webhook a scelta (`ErrorReporting.WebhookUrl` in `global-settings.local.json`, vuoto = spento) per ogni eccezione non applicativa (un bug vero) o applicativa con status ≥500 — mai un 4xx, traffico normale. Nessun pacchetto NuGet in più: solo `HttpClient` via `IHttpClientFactory`, stesso schema del mailer.
- Chiamato già da `ApiExceptionHandler`, non a mano: accodato su `IBackgroundTaskQueue` con uno snapshot immutabile (`ErrorReport`) costruito sincronamente — mai la `HttpContext` live dentro un task in background, che Kestrel ricicla subito dopo la risposta.
- Il payload porta `project` (da `project.name`): pensato per più progetti sulla stessa VPS che condividono un solo webhook/relay, restando comunque distinguibili.
- Deliberatamente un webhook generico, non un client nativo per un vendor specifico: a differenza di SMTP, il formato di ingestione di un APM (Sentry incluso) non è uno standard — legarlo dentro l'Engine vorrebbe dire far ereditare a ogni figlio il rischio che quel vendor cambi la sua API privata. Chi vuole un vendor specifico scrive un piccolo relay di traduzione fuori dal template, riusabile su tutti i propri progetti.
- Verificato: `dotnet build` (0 warning, 0 errori).

### Checklist di pre-lancio incorporata negli script di deploy

Un documento "cosa non dimenticare prima di andare live" è utile solo se qualcuno lo riapre il giorno del deploy vero — di norma non succede. Il promemoria vive quindi dentro lo script che lancia davvero la pubblicazione, accanto ai guard sui segreti già esistenti.

- Nuova `br1_content_placeholder_warnings` (`scripts/lib/br1-config.sh`), condivisa da `deploy.sh` e `deploy-release.sh`: avvisa, senza bloccare, se `project.name` è ancora il default `"App"` o se `backend/data/identity.json` è ancora lo scheletro vuoto lasciato dall'eject. `deploy-release.sh` verifica solo `project.name`: modello artifact-based, niente sorgente sulla VPS, `identity.json` non c'è da controllare.
- Non bloccante di proposito: sono stati finali legittimi in alcuni casi (`identity.json` vuoto nasconde da solo footer e blocco legale, vedi `README.md`).
- Verificato a mano contro dati segnaposto e dati reali del repo (nessun falso positivo/negativo).

### Cookie tecnici: separati in `Technical` (sempre esenti) e `TechnicalOptional` (PWA/SW, consenso vero)

La categoria `Technical` copriva due cose diverse sotto lo stesso nome: i cookie strettamente necessari (sessione, memoria del consenso), esenti da consenso per legge (art. 122 Codice Privacy / art. 5.3 ePrivacy), **e** il Service Worker/PWA built-in, che invece va oltre il minimo necessario (installabilità/offline) ed è tecnico ma non indispensabile. Il banner mostrava comunque uno switch su "Technical" per il caso PWA: uno switch su qualcosa di dichiarato esente per legge è un'incoerenza legale, non solo terminologica.

- Nuovo valore enum `ConsentCategory.TechnicalOptional`: il Service Worker (`ngsw-worker.js` in `ENGINE_COOKIE_MAP`) e gli eventuali cookie tecnici-ma-non-indispensabili di progetto ora vivono qui, con switch esplicito nel banner — stesso trattamento di Analytics/Profiling (proprio signal, propria voce `CONSENT_KEYS`/`CONSENT_COOKIE_MAP`, propria pulizia alla revoca).
- `Technical` resta solo per ciò che è davvero strettamente necessario: mai uno switch, solo un badge informativo ("Necessari" — prima "Obbligatorio"/"Required", cambiato per riflettere che l'utente non ha scelta, non che sia un obbligo generico). `isCategoryAccepted(Technical)` ora ritorna sempre `true`, senza condizioni: prima era legato a un signal che, per come `hasTechnicalCategory` è composto (bearerToken/cookie di progetto entrano in `_cm` per vie che quel computed non copre tutte), poteva in teoria bloccare in silenzio la scrittura di un cookie Technical built-in futuro — oggi non successo solo per l'incrocio di più guardie indipendenti (`TokenService`/`ESSENTIAL_ENGINE_STORAGE_KEYS`), non per garanzia esplicita.
- Nuovo `hasTechnicalCategory()` (banner/policy: "c'è qualcosa da dichiarare in Technical?") separato da `isTechnicalOptionalNeeded()` (banner: "serve un vero consenso in TechnicalOptional?") — prima un unico `isTechnicalNeeded()` confondeva le due domande.
- **Breaking per i figli con `COOKIE_MAP` proprio:** una voce che oggi usa `ConsentCategory.Technical` ma NON è strettamente necessaria (va oltre il minimo per erogare il servizio) va spostata a `ConsentCategory.TechnicalOptional` — altrimenti finisce dichiarata come esente per legge quando non lo è. Rinominata anche la chiave i18n `consentTechnicalDescrizioneListaCookie` → `consentTechnicalOptionalDescrizioneListaCookie`.
- Verificato: `dotnet build` non tocca quest'area (frontend-only); build di produzione frontend (type-check incluso) pulita.

### Identità: `titolareDelTrattamento` (GDPR art. 4.7) e `responsabileProtezioneDati`/DPO (GDPR art. 37)

Due nuovi campi opzionali di `SiteIdentity`, entrambi `LegalRole { Nome, Email }`, resi nel footer/pagine legali dallo stesso `IdentityRenderComponent` che già rende ragione sociale/sede/rappresentante legale. Nessun fallback automatico su nessuno dei due: nella maggior parte dei siti (P.IVA singola) il titolare coincide con l'azienda stessa, già esposta da `ragioneSociale`/`contatti.email` — ripeterlo sarebbe rumore; un DPO "presunto" per chi non ne ha uno inventerebbe una carica che non esiste (la designazione è obbligatoria solo per PA/monitoraggio sistematico/dati particolari su larga scala). Assenti ⇒ nessuna riga, come già per gli altri campi opzionali dell'identità.

- Email di entrambi i ruoli validata con lo stesso `ValidEmail` (`MailAddress`) già usato per `contatti.email`/`pec` — fail-fast su un valore presente ma malformato, coerente col resto del modello identità.
- `PolicyComponent`: la Cookie Policy interpola `{{companyProfile}}` con l'identità completa (nuova sezione "Titolare del trattamento"/"Data controller" in `cookie.it.md`/`cookie.en.md`).
- Nuovo `hasIdentityContent()` (esportato da `identity-render.component.ts`): l'identità può esistere (non `null`) ma avere ogni campo vuoto — la Cookie Policy ora monta `app-identity-render` solo se c'è davvero qualcosa da mostrare, invece di riservare uno spazio vuoto.
- **Fix collaterale**: nella colonna Contatti del footer, gli orari (fino a 7 righe) sommati a email/badge allungavano quella colonna molto più delle colonne societarie/legali accanto. Spostati in una colonna a sé.
- Verificato: `dotnet build` (0 warning, 0 errori); build di produzione frontend pulita.

### Footer: pagine legali auto-derivate in una fascia "small prints", non più una voce di `footerNav`

Le pagine legali (Privacy/Cookie/TOS/Note Legali/Accessibilità) erano dichiarate a mano in `site.ts` come un `addGroup` annidato dentro `footerNav` — una colonna della griglia di navigazione, alla pari di categorie di prodotto o sezioni del sito, quando concettualmente sono un'altra cosa (small prints istituzionali, pattern già usato da footer PA/Designers Italia).

- Nuovo `BuiltSite.getLegalFooterLinks(lang)` (`siteBuilder.ts`): risolve `config.legalPages` (privacy/cookie/tos/legal/accessibility, in quest'ordine fisso) direttamente in `NavLink[]`, senza bisogno di dichiararle in `footerNav`. Uno slot omesso o una pagina rimossa da `pages` sparisce da solo dalla fascia.
- Nuovo `app-footer-link-row` (`components/footer-link-row/`): riga orizzontale compatta senza titolo, condivisa da due consumer — la nuova fascia legale in `footer.component` e i link/pagine sciolti in cima a `footerNav` (fuori da un `addGroup`), che prima occupavano una colonna intera per un solo link. `FooterNavComponent` ora separa `groups()` (colonna a sé) da `standaloneLinks()` (riga compatta).
- Nuovo `.footer-nav-groups` (`_footer.scss`): griglia fluida `auto-fit`/`minmax(160px, 240px)` al posto delle colonne Bootstrap fisse (`col-lg-2`), centrata anche con un solo gruppo — la larghezza piena lasciava un gruppo singolo sbilanciato a sinistra.
- `site.ts`/`setup.mjs` (demo + eject): rimosso il gruppo `menuPolicy` da `footerNav`, `footerNav` ora contiene solo il link libero di progetto (GitHub).
- **Breaking per i figli che personalizzano `footerNav` in `site.ts`** (file di Dominio, non toccato dal merge): chi aveva copiato lo stesso pattern (`addGroup` con le pagine legali) può rimuoverlo — le pagine legali compaiono ora comunque, nella fascia dedicata. Non è un errore lasciarlo: risulterebbe solo duplicato (una volta nella fascia automatica, una volta nella colonna di `footerNav`).
- Verificato: build di produzione frontend (type-check incluso) pulita.

### Fix: guard/resolver potevano leggere la lingua sbagliata durante la navigazione

`PageBaseComponent` allinea `TranslateService.currentLang()` alla lingua della route solo al montaggio del componente — che avviene **dopo** la fase Guard e la fase Resolve di Angular Router. Un resolver che legge `currentLang()` come fallback (`content.resolver.ts`) o un guard che ne dipende poteva quindi trovare ancora la lingua precedente durante la navigazione, non quella della route appena richiesta. `authGuard` se n'era già accorto e leggeva `route.data['lang']` invece di `currentLang()`, ma solo per sé stesso — ogni nuovo guard/resolver avrebbe dovuto reimplementare lo stesso accorgimento a mano.

- Nuovo `languageSyncGuard` (`route-guards.ts`), applicato a **ogni** route in `routing.ts` (non solo quelle protette): allinea `currentLang()` alla lingua della route (`await translate.setLanguage(lang)`) prima che qualunque guard/resolver a valle giri. Angular Router completa l'intera fase Guard prima di iniziare Resolve, quindi basta un guard qualsiasi nell'array a garantire l'ordine.
- Verificato: build di produzione frontend (type-check incluso) pulita.

### Revisione di correttezza esaustiva, per aree, su tutto il repository

Cinque revisori paralleli, ciascuno su una fetta del repo (frontend Engine, frontend Dominio/Demo, backend Engine, backend Dominio/Demo, scripts/build/config/CI), con l'istruzione di trovare solo bug reali e concreti, non di stile, e di verificare ogni doc comment sospetto con `git log -p` prima di segnalarlo. Ogni finding riportato è stato riverificato a mano contro il sorgente reale prima di applicare un fix (il pattern che aveva già smascherato la regressione di `AccountService` sopra). Sei bug reali trovati e corretti:

- **`TranslateService.setLanguage()` (frontend Engine) — race condition sul cambio lingua.** Chiamato da più punti indipendenti (mount di ogni pagina, selettore lingua nella navbar, guard di login) senza alcuna guardia di sequenza: una chiamata più vecchia poteva risolversi *dopo* una più recente e sovrascrivere `currentLang`/`<html lang>`/i cataloghi caricati con uno stato non più coerente con l'URL corrente — riproducibile con un doppio click veloce sul selettore lingua, o una navigazione rapida durante un fetch lento. Aggiunto un token di sequenza (stesso pattern di `renderToken` in `img-render.directive.ts`): la risposta di una `setLanguage()` ormai superata viene scartata invece di scrivere lo stato.
- **`BlobStore.SaveAsync(Stream, string extension, ...)` (backend Dominio) — guardia path-traversal mancante sulla scrittura.** `TryResolve` (usato da lettura/cancellazione) valida il percorso risolto contro la cartella upload; l'overload di scrittura no — costruiva `filePath` concatenando `extension` nello slug senza mai controllarlo. Con l'unico chiamante HTTP odierno (`SaveAsync(IFormFile)`, che deriva l'estensione con `Path.GetExtension`) non è sfruttabile, ma è un metodo `virtual` esplicitamente pensato per essere esteso dai progetti figli, e il doc comment della classe promette la guardia per l'intero store. Allineata la stessa validazione anche in scrittura.
- **`UploadFormComponent` (frontend Dominio) — filtro `accept` applicato solo al drag-and-drop.** `onDrop` rifiutava le estensioni non ammesse, `onFileSelected` (click) no — l'attributo HTML nativo `accept` è solo un suggerimento per il selettore del sistema operativo ("Tutti i file" lo bypassa), quindi lo stesso file scelto per click passava senza controllo mentre trascinato veniva rifiutato. Estratto un unico metodo condiviso dai due percorsi.
- **`generate-statics.ts` (build) — `SupportedLanguages: []` esplicito produceva un sito senza rotte.** Il fallback `_supportedRaw ?? [DEFAULT_LANG]` copre solo `null`/`undefined`, non un array vuoto (che lo schema JSON vieta solo sulla carta — nessuna validazione lo applica a runtime). Con `[]`, `AVAILABLE_LANGS` diventava `[]`, `routing.ts` e `siteBuilder.ts` costruiscono rotte/sitemap iterando su quell'array: zero pagine sopravvivevano (solo le route d'errore), sitemap/llms.txt restavano vuoti — un'interruzione totale e silenziosa del sito, non intercettata da `scripts/test/i18n-check.sh` perché quello script ha già un fallback equivalente ma scritto in modo indipendente (passa comunque in CI). Allineata la guardia.
- **`scripts/backup.sh` — `RETENTION=0` cancellava il backup appena creato.** `tail -n +$((RETENTION + 1))` con `RETENTION=0` diventa `tail -n +1`, che include anche l'archivio creato in quello stesso run fra i "vecchi da eliminare" — lo script terminava con zero backup su disco stampando comunque "Backup completato". Forzato un minimo di 1 con warning esplicito.
- **`Release di Produzione.yml` — input `tag` interpolato direttamente in uno step shell.** Pattern classico di script-injection nelle GitHub Actions (un'espressione `${{ }}` finisce nel testo dello script prima che bash lo esegua). Non sfruttabile oggi (`workflow_dispatch` richiede già accesso in scrittura al repo), ma passato per `env:` per coerenza con il resto del progetto.

Più due correzioni di doc comment che affermavano un comportamento diverso da quello implementato (in `EngineAuthController`: "generazione e validazione token" quando `AuthService` genera soltanto; in `IconComponent`: default documentato `lift`, default reale `none`).

Segnalato ma non corretto, in attesa di una decisione del maintainer: la pagina `/impostazioni` (autenticata) riusa `SocialComponent` come componente, ma `ContentResolver` non ha un `case` per `PageType.Impostazioni`: la pagina risolve sempre a contenuto vuoto e si renderizza come un'area completamente bianca, senza errori né messaggio. Non rompe nulla, ma non è chiaro se sia una demo minimale intenzionale o uno scaffold dimenticato a metà. Risolto in seguito: la demo ha ora un `ImpostazioniComponent` suo (dati della sessione, uscita, pausa dell'effetto di sfondo).

Verificato: build di produzione frontend (`scripts/test/tsc-check.sh`) e `dotnet build` backend dopo ogni batch di fix, entrambi puliti; `generate-statics.ts` rieseguito direttamente (output identico); sintassi bash e YAML validate.

### Ripristinato il fail-closed sulle credenziali demo in Production (regressione di sicurezza)

Revisione di correttezza estesa a tutto il repository (non solo al branch): il commit `587ad21` ("fix (engine) migliorie cookle e bottone", 11 luglio 2026) aveva rimosso da `AccountService.ValidateCredentialsAsync` il controllo che rifiuta le credenziali demo (`admin`/`Password1!`) quando l'ambiente è Production, lasciando però il campo `_env`, il parametro del costruttore e il commento XML ("fail-closed sulle credenziali demo in Production") tutti al loro posto, a dichiarare una protezione che non esisteva più. `_env` era diventato un campo scritto e mai più letto: il segnale che ha fatto emergere la regressione.

Impatto concreto: un progetto figlio che accende il login (valorizza `Security.Token.SecretKey`) ma dimentica di sostituire `AccountService` con la propria verifica reale, distribuito in Production, avrebbe accettato in autenticazione le credenziali demo (pubbliche, perché scritte nel sorgente di un template open-source), ottenendo un JWT valido con ruolo `admin`. Nessun altro controllo a runtime lo impediva.

Fix: ripristinato il blocco `if (_env.IsProduction() && validUsername == "admin" && validPassword == "Password1!") throw new UnauthorizedException();` con log esplicito, esattamente come prima della regressione. La condizione è sulle costanti compile-time, quindi si disattiva da sola non appena un progetto sostituisce le credenziali demo con la propria logica.

Verificato con `dotnet build` (0 warning, 0 errori).

### Revisione sicurezza + qualità del codice di questo giro (nessun fix di sicurezza necessario)

Due controlli dedicati sul diff completo del branch: una security review focalizzata su ciò che è stato introdotto (gestione GPC, rimozione cookie lingua, rimozione alias deprecati), che non ha trovato nessuna vulnerabilità ad alta confidenza, e una revisione di qualità (riuso, semplificazione, efficienza, altitudine) via 4 controlli paralleli.

- Estratto `applyGpcOptOut()` in `CookieConsentService`: la logica di opt-out GPC per Analytics e Profiling era duplicata riga per riga; ora è un metodo unico condiviso, pronto a coprire una terza categoria futura senza ricopiare il pattern.
- Altri finding emersi dai controlli riguardavano codice preesistente su `main`, non introdotto da questo branch (falso positivo da un `origin/main` locale non aggiornato durante l'analisi) — scartati come fuori scope, non applicati.

### Chiarito che Google Consent Mode v2 è obbligatorio, non un extra opzionale

I due titoli di sezione ("predisposizione, non attiva di default" in AGENTS.md, "ricetta pronta, non attiva di default" in frontend/README.md) suonavano come un miglioramento facoltativo. Il corpo del testo era già accurato (cita la scadenza del 28 marzo 2024), ma il titolo, quello che si legge per primo e spesso l'unico se si scorre veloce, no. Verificato: Consent Mode v2 è obbligatorio dal 2024, pieno enforcement nel 2026 (senza, un account perde remarketing/conversion modeling per il traffico UE/UK). Titoli riformulati in entrambi i file per dire questo fin da subito.

### Colmate le lacune emerse da una revisione junior/senior della documentazione

Fatta rileggere tutta la documentazione (root README, frontend/backend README, AGENTS.md, QUICKSTART.md, DOCKER_README.md) con due letture indipendenti (uno sviluppatore junior che deve completare un task, un architetto senior che valuta l'adozione) per trovare cosa manca o è spiegato debolmente. Ogni claim aggiunta è stata verificata contro il codice reale prima di scriverla, non dedotta.

Correzioni di accuratezza (esempi che non avrebbero compilato o punti ancora disallineati dal codice):
- QUICKSTART.md e una seconda occorrenza in `README.md` ripetevano la stessa confusione "pagine dichiarate in `site.ts`" già corretta altrove — sfuggite al giro precedente perché fuori dai file toccati allora.
- Tre snippet copiabili (`frontend/README.md` ×2, `AGENTS.md` ×1) mostravano `component: () => import('./x.component')` **senza** `.then(m => m.XComponent)` — non compila, il tipo dichiarato da `LeafPageInput.component` è `Promise<Type<...>>`, non la promise nuda del modulo.
- La ricetta "Aggiungere una pagina" in AGENTS.md aveva anche `extends PageBaseComponent { }` senza l'argomento di tipo — sempre richiesto, nessun default, ogni pagina reale del template lo valorizza (`<void>`, `<string>`, ecc.).
- `mapping.json` (asset id → file) era descritto come "generato al build": è mantenuto a mano, nessuno script lo scrive.

Lacune reali colmate (verificate leggendo il codice, non inventate):
- Come registrare un nuovo asset (`frontend/README.md`) — mancava del tutto.
- `children` (rotta annidata) vs `addGroup` (voce di menu annidata) — stesso termine "annidamento" per due meccanismi diversi, ora contrastati con un esempio.
- Rate limiter: soglie hardcoded (non configurabili da `global-settings.json`) e per-istanza (nessun backplane condiviso, stesso limite già segnalato per `IContentStore`/`INotificationStream`).
- Nessun refresh token: alla scadenza serve un nuovo login, ora dichiarato esplicitamente invece di lasciarlo dedurre dai meccanismi sparsi.
- Conseguenze concrete della rotazione di `Token.SecretKey` (logout di tutti) e `CryptoSecret` (dati già cifrati diventano illeggibili).
- Firme reali di `AccountService.ValidateCredentialsAsync`/`DeleteAccountAsync` per chi sostituisce il login demo.
- Override del limite di upload di `BlobController` — la versione precedente ipotizzava un pattern a ereditarietà (`override`/`base.Upload`) che non esiste: `Upload` vive per intero nel controller di Dominio, si cambia l'attributo e basta.
- Sintomo silenzioso di `SessionInfo`/`session.dto.ts` disallineati (campo `undefined`, nessun errore).
- PWA (`isWebApp: true`) + token in `sessionStorage`: il rilancio dell'app installata può creare un nuovo contesto di navigazione e sloggare silenziosamente l'utente.
- Osservabilità: `Logger` è `ILogger` standard, nessuna metrica/tracing cablato oltre `/health` — dichiarato invece di lasciarlo silenzioso.
- Asimmetria dei gate CI: sei controlli in CI sono tutti frontend, il backend ha solo lo scan vulnerabilità NuGet, nessun progetto di test nella solution oggi.
- `backup.sh` fa un `tar` a caldo del volume senza stop dei container: innocuo oggi (`uploads-data` ha slug immutabili, `db-data` non è ancora scritto da nessuno) ma da rivalutare se il progetto migra a un DB reale su quel volume.
- Nessuna policy di versioning formale del template (niente semver): documentato che la garanzia reale è l'elenco "Dominio a contratto fisso" + la lettura di `CHANGELOG.md` prima di un merge, non inventata una promessa che non esiste.
- Recipe mancanti in AGENTS.md (Mailer, upload/servire un file) — feature di prim'ordine nei README completi ma invisibili a chi lavora solo dalle ricette rapide.
- Pointer esplicito da AGENTS.md alla tabella "Dominio a contratto fisso" del README principale, per chi risolve un conflitto di merge partendo solo dalle ricette rapide.

### Audit documentazione: tre residui della rimozione del cookie lingua rimasti nel README

Giro di verifica dedicato: la documentazione deve fotografare lo stato attuale del codice, non alludere a comportamenti precedenti. Cercate sistematicamente frasi storiche/narrative ("in precedenza", "storicamente", ecc.) in tutti i `.md` del repo (CHANGELOG.md escluso, che è storico per natura): nessuna trovata, i giri precedenti erano già stati accurati sul registro. Trovati invece tre riferimenti rimasti disallineati dal codice in `frontend/README.md`, sfuggiti alla pulizia del cookie lingua:

- La sezione "Controllo Versione" citava ancora "multilingua"/"sito mono-lingua" come condizioni del gate sul consenso tecnico — `isTechnicalNeeded` non lo considera più da tempo.
- "Pagine legali" citava "cookie (multilingua, PWA...)" come motivo per cui lo slot `cookie` è obbligatorio — stessa condizione già rimossa da `hasCookiesConfigured`.
- "Script di Build" citava "pagina cookie" come consumatore dei codici lingua a build-time — corretto in "routing per-lingua", coerente con la correzione già fatta altrove (`generate-statics.ts`, `global-settings.types.ts`, `global-settings.schema.json`, `app.config.server.ts`).

### Chiarito ulteriormente dove vivono le pagine: `pages/*.pages.ts`, non `site.ts`

Un giro precedente aveva già corretto l'apertura dei README; restava impreciso il dettaglio: la sezione "Pagine & rotte" era ancora intitolata `(site.ts)`, e il passo 4 del Developer Journey diceva di usare `requiresAuth: true` "nella dichiarazione in `site.ts`" quando in realtà è un campo di `LeafPageInput`, dichiarato nel file di area.

- `frontend/README.md`: sezione rinominata `(pages/*.pages.ts + site.ts)`, con una tabella esplicita "cosa va dove" (path/pageType/component/requiresAuth/renderMode/layout/description/otherSEO/children/externalUrl nel file di area; homePage/loginPage/legalPages/shell/isWebApp/onlyPlainImage/headerNav/footerNav in site.ts). Corretto anche il passo 4 del Developer Journey.
- `siteBuilder.ts`: i commenti JSDoc di `BasePageInput`/`ParentPageInput`/`LeafPageInput`/`ExternalPageInput`/`SitePageInput` dicevano ancora "dichiarabile in `site.ts`" — sono il tooltip che l'IDE mostra scrivendo una pagina, quindi la fonte di confusione più autorevole di tutte. Riallineati alla convenzione reale.

### Aggiunto `aria-hidden` alle icone FontAwesome decorative rimaste scoperte

Verificate le ~56 icone FontAwesome del template: 21 erano prive di `aria-hidden="true"` pur essendo puramente decorative (sempre affiancate da testo visibile o dentro un elemento già etichettato). Metà del codice applicava già la convenzione giusta, l'altra metà se l'era persa per strada. Corrette in `upload-form`, `login-form`, `login.component`, `cookie-banner` (pulsante di riapertura) e `policy.component` (icone di categoria, in entrambe le viste). Cinque falsi positivi individuati e lasciati intatti: già coperti da un `aria-hidden` sul contenitore padre (le intestazioni di sezione in `home.component.html`) o sullo stesso tag su una riga successiva.

Nota: non si tratta di un problema del web-font come metodo di delivery (i numeri non giustificano una migrazione a SVG per un template che vuole dare accesso all'intero catalogo icone a ogni figlio: l'intero set FontAwesome pesa 508 KB come font contro 8.3 MB come SVG raw), solo disciplina incoerente nei singoli template.

### Rimossi gli alias deprecati `setCookie`/`getCookie`/`removeCookie` (breaking)

Erano tenuti solo per non rompere call-site esistenti dai tempi in cui l'API era cookie-only; oggi il template è troppo giovane per avere un vincolo di compatibilità reale da onorare, quindi via. Usa `set`/`get`/`remove` (stessa firma, instradano anche sul Web Storage).

- Migrate tutte le chiamate interne di `CookieConsentService` (costruttore, `persistConsent`) ai metodi non-deprecati.
- Ripulite le doc (`README.md`, `AGENTS.md`, commenti in `cookie-type.ts`) dai riferimenti agli alias e da un esempio ormai orfano (la persistenza lingua via SSR, rimossa in un commit precedente).
- **Fix collaterale**: rinominata la sezione `// ── Backward-compat static methods` in `ThemeService` — l'etichetta era sbagliata, quei metodi statici sono l'algoritmo di calcolo palette attivo (usato sia da `computePalette` sia dalla generazione SSR dei tag `<head>`), non compatibilità con niente. Nessuna modifica di comportamento, solo il nome della sezione.
- **Fix collaterale**: rimossi due import morti (`onNavigationEnd`, `Router`) in `cookie-banner.component.ts`, residuo di refactoring precedenti.
- **Se hai un figlio che chiama `setCookie`/`getCookie`/`removeCookie`**: al merge di questo aggiornamento, sostituiscili con `set`/`get`/`remove` — stessa firma, nessun altro cambiamento richiesto.

### Chiarita la relazione `site.ts` ↔ `pages/*.pages.ts` in apertura README

Il paragrafo di apertura ("in `site.ts` dichiari un oggetto JSON") lasciava intendere che le pagine si dichiarassero lì, quando in realtà vivono nei file di area sotto `pages/*.pages.ts` fin dall'inizio. Il corpo della documentazione lo spiegava già bene più avanti, ma la primissima impressione era fuorviante. Aggiornati il paragrafo di apertura di `frontend/README.md`, la tabella comparativa e l'albero directory in `README.md` (principale) per dire la stessa cosa fin da subito.

### Onorato automaticamente il segnale Global Privacy Control (GPC)

`CookieConsentService` legge ora `navigator.globalPrivacyControl` e, se il browser (o un'estensione) lo manda, tratta Analytics e Profiling come già rifiutati (mai i cookie Technical, che GPC non copre). Motivazione: dal 2026 California, Colorado e Connecticut riconoscono GPC come Universal Opt-Out Mechanism e ne richiedono il rispetto per legge (controlli congiunti già avviati tra i tre stati; una prima sanzione da $1.35M già comminata a settembre 2025 per averlo ignorato). Per l'UE non cambia nulla, il banner opt-in resta più severo, ma un template pensato per essere riusato non può ignorare un segnale che il browser manda gratuitamente.

- Nuovo `consent.gpcSignaled: boolean`, valutato una volta all'avvio (browser-only, sempre `false` in SSR — stesso principio di `isNeeded`).
- L'opt-out va **registrato**, non solo applicato in-memory: se l'utente non ha ancora risposto esplicitamente per Analytics/Profiling, viene scritto subito il cookie di rifiuto, altrimenti il banner riproporrebbe la stessa domanda ad ogni visita nonostante il browser stia già rispondendo "no". Una scelta manuale successiva dal banner prevale sempre.
- Il banner mostra una conferma visibile (`gpcRilevatoBannerCookie`) quando il segnale è stato onorato — richiesto dalle normative che lo trattano: non basta rispettarlo, va anche mostrato che lo è stato.
- **Fix collaterale**: `tecniciDescrizioneCategoriaCookie` citava ancora "preferenza lingua" come esempio di cookie tecnico, residuo della rimozione del cookie lingua — sostituito con "funzionalità offline/PWA".

### Rimosso il cookie di preferenza lingua e il redirect automatico su Accept-Language (breaking)

Il cookie `lang` e la guard `langRedirectGuard` (che rediregeva la primissima visita su un URL non prefissato verso la lingua del browser) sono stati rimossi. Motivazione: da tempo l'URL, non più il cookie/Accept-Language, è l'unica fonte di verità sulla lingua di una pagina; il redirect automatico sopravviveva solo per decidere se rifare quella scelta ad ogni visita su `/`. Google ("Managing Multi-Regional and Multilingual Sites") raccomanda esplicitamente di evitare redirect basati sulla lingua percepita, perché rischiano di impedire a Googlebot, che non invia un `Accept-Language` significativo, di scoprire le varianti; il W3C conferma che l'approccio URL-based è preferibile per caching/SEO. Un sito multilingua ora atterra sempre sulla lingua di default su `/`; il cambio lingua resta sempre disponibile ed esplicito dal selettore in navbar.

- `TranslateService`: rimossi `persistLanguage`, l'`effect` che salvava la lingua al consenso tecnico, e ogni dipendenza da `CookieConsentService`.
- `CookieConsentService`: rimossi `getSavedLanguage`/`setSavedLanguage`/`clearSavedLanguage` e la voce `lang` da `ENGINE_COOKIE_MAP`. La sola presenza di più lingue non rende più necessario il consenso tecnico (`isTechnicalNeeded`) né obbliga la pagina Cookie Policy (`hasCookiesConfigured`) — un sito multilingua puro, senza PWA né cookie di progetto, può ora non avere banner cookie affatto.
- `route-guards.ts`/`routing.ts`: rimossi `langRedirectGuard` e il relativo pattern anti-bot, ora inutili.
- **Se hai un figlio con più lingue**: al merge di questo aggiornamento, verifica se `legalPages.cookie` resta necessario (potrebbe non esserlo più) e se la Cookie Policy va rigenerata/aggiornata di data.

### Voci di menu visibili solo da loggato (`authOnly` su `addPage`/`addLink`/`addGroup`)

`requiresAuth: true` su una pagina protegge la rotta (redirect al login/401), ma non nascondeva la voce di menu corrispondente: un link verso un'area riservata restava visibile (e cliccabile) anche da sloggato, rimbalzando poi al login. Le due cose restano deliberatamente disaccoppiate (un link può restare sempre visibile pur protetto, o sparire senza che la pagina richieda login): l'una non implica l'altra.

- `addPage`/`addLink`/`addGroup` accettano ora un terzo parametro opzionale `{ authOnly: true }`: la voce — o, su `addGroup`, l'intero gruppo coi suoi figli — compare in navbar e footer solo per utenti loggati, sparendo del tutto per visitatori e bot. Un gruppo rimasto senza figli visibili dopo il filtro sparisce a sua volta.
- Nuovo `filterNavByAuth` (`siteBuilder.ts`), applicato a runtime in base allo stato di login: `TokenService.isLoggedIn()` nella navbar (Engine), `AuthService` nel footer (Dominio, stesso pattern già usato da `user-nav.component.ts`). In SSR e prima dell'idratazione l'utente risulta sempre sloggato — coerente con `requiresAuth`, che già esclude quelle pagine da sitemap/SSR.
- Volutamente binario (loggato/sloggato), non un sistema di ruoli: la granularità per-ruolo resta complessità di Dominio, non un seam dell'Engine.
- Demo aggiornata: `PageType.Impostazioni` (già `requiresAuth: true`) è ora anche `authOnly: true` in `site.ts`.

### Navbar: le voci di primo livello in eccesso confluiscono in un dropdown "Altro"

Oltre le 6 voci dirette in `headerNav` (soglia già segnalata da un warning in console) la navbar desktop non aveva overflow: `flex-wrap: nowrap` di Bootstrap le spingeva fuori dalla viewport, letteralmente irraggiungibili senza scroll orizzontale. Un tentativo CSS-only (`flex-wrap: wrap`) è stato scartato perché, per come il browser calcola la dimensione minima automatica di un flex-container che va a capo, faceva collassare a una voce per riga anche il caso comune (poche voci, spazio abbondante).

- La navbar misura ora la larghezza reale disponibile (`ResizeObserver` su contenitore e lista) e sposta le voci che non entrano in un dropdown finale **"Altro"** — stesso rendering di un `addGroup` dichiarato, nessuna duplicazione di template. Attivo solo oltre la soglia raccomandata (6): sotto, nessun costo aggiuntivo.
- Ricalcolato anche al cambio lingua (le label possono cambiare larghezza) e, insieme alla funzionalità sopra, al login/logout se il menu contiene voci `authOnly`.
- **Fix collaterale**: `_utilities.scss` applicava `overflow-x: hidden` al `.container-fluid` anche esattamente a 768px (il resto del progetto tratta 768px come desktop), forzando `overflow-y: auto` e tagliando qualunque dropdown che dovesse sforare in verticale a quella larghezza esatta — bug preesistente, colpiva già la voce "Policy", non solo la nuova "Altro". Corretto a `max-width: #{lib.$bp-md - 0.02px}`.

### Breakpoint desktop/mobile: sorgente unica condivisa fra SCSS e TS (`breakpoints.ts`)

Il breakpoint `768px` era hardcoded indipendentemente in due file TS (`navbar.component.ts`, `nav-submenu.component.ts`) oltre che nello SCSS: un cambio del breakpoint richiedeva ricordarsi di tre punti, con rischio di silenziosa divergenza.

- Nuovo `--bp-md` (custom property CSS, iniettata in `_base.scss` da `lib.$bp-md`) e `breakpoints.ts` → `isDesktopViewport()`, che la legge via `getComputedStyle` invece di duplicare il numero. Adottato da entrambi i punti TS che ne avevano bisogno.

### Guardia contro un `environment.ts` non rigenerato (`configFingerprint`)

`ng serve` lanciato direttamente (bypassando i pre-hook `predev`/`prestart`) o un `global-settings.json` modificato senza rilanciare la build lasciavano `environment.ts` disallineato dalla configurazione reale, senza alcun segnale: l'SSR partiva comunque, semplicemente con identità/tema/lingue stantii.

- `generate-statics.ts` scrive ora in `environment.ts` un `configFingerprint`: hash SHA1 (12 caratteri) delle sole sezioni identity-critiche di `global-settings.json` (`project`/`Localization`/`site`, mai `.local.json`). `server.ts` lo ricalcola al boot dal config letto a runtime e confronta i due valori, stampando un warning su mismatch — un segnale di dev, non un gate bloccante.
- **Effetto collaterale corretto**: `generate-statics.ts` ora fonde `global-settings.local.json` sopra il base nello stesso modo di `server-env.ts` (nuovo `settings-merge.ts`, `deepMergeSettings`, condiviso fra i due) — prima leggeva solo il file base in locale, creando un potenziale falso positivo del fingerprint per chi ha segreti che toccano anche `project`/`Localization`/`site` in `.local.json`. Il percorso Docker (`BR1_PROJECT_JSON`) resta volutamente solo-base, senza segreti.

### Dipendenze: risolte 9 vulnerabilità (Angular, sharp, body-parser)

`npm audit` segnalava CVE su 8 pacchetti `@angular/*` (bloccati su `21.2.17` nonostante versioni patchate compatibili nel range dichiarato, dove `npm audit fix` da solo non bastava e serviva `ng update`), su `body-parser` e sulla major `0.34` di `sharp`.

- Bump a `@angular/*` `^21.2.20`/`^21.2.21` (via `ng update @angular/core@21 @angular/cli@21`), `sharp` `^0.34.5` → `^0.35.3`.
- `sharp` 0.35 ha ristrutturato gli export dei tipi da namespace CJS a export ESM nominati: fix del breaking change in `routes/og-preview.ts` (`sharp.OverlayOptions` → `import { type OverlayOptions }`).
- 0 vulnerabilità rimaste in `npm audit --omit=dev` (produzione). Restano note e non applicate 5 vulnerabilità *high* nella sola catena dev `pa11y → puppeteer → extract-zip`: richiederebbero un downgrade di 3 major di `pa11y`, giudicato sproporzionato per una dipendenza di solo test.

### Budget del bundle di produzione: `850kB`/`1MB` → `950kB`/`1.1MB`

Il bundle iniziale del template (prima ancora di una riga di contenuto del progetto figlio) pesa ~860kB raw (Bootstrap + Font Awesome + Angular core + SweetAlert2 CSS, tutti già ottimizzati/lazy dove possibile), sopra il default `850kB` generato da `ng new` per un progetto Angular vuoto. Stripping/subsetting di Bootstrap o Font Awesome è stato scartato: rischioso per un template pensato per usi molto diversi fra loro, senza sapere in anticipo cosa un figlio userà davvero.

- `angular.json`: budget iniziale alzato a `950kB` (warning) / `1.1MB` (errore, l'unico che blocca `ng build`/CI). Ragionamento e scomposizione per libreria in `frontend/README.md` § Bundling.

### Fix: selettore lingua non allineato a destra senza voci di menu

`justify-content: space-between` nel container della navbar richiede esattamente due figli flex diretti; un terzo elemento rompeva l'allineamento quando `headerNav` non dichiarava alcuna voce: il selettore lingua smetteva di restare a destra su desktop. Corretto senza toccare il caso con voci di menu, verificato su 15 scenari reali (0 / 4-5 / molte voci di menu × 5 ampiezze di viewport).

### QUICKSTART: la "nascita" (remote `template` + merge) è ora il primo passo

Il flusso nascita → aggiornamento dell'Engine era descritto solo nel README (sezione Template vivo); il QUICKSTART partiva dritto da `node setup.mjs`, senza mai dire di aggiungere il remote `template`. Un progetto avviato seguendo solo il QUICKSTART nasceva quindi scollegato dal template, e il successivo `git merge template/main` non aveva con chi parlare.

- Nuovo **passo 1 "Nasci dal template"** in `QUICKSTART.md`: il progetto vive in un repo proprio, il template entra come secondo remote e lo si innesta una volta sola con `git merge template/main --allow-unrelated-histories`. Gli aggiornamenti successivi sono `git fetch template && git merge template/main` (senza flag: la storia è ormai collegata), con rimando al README per le regole di conflitto. I passi successivi sono rinumerati (battesimo → 2, file → 3, up → 4).
- **Niente `--squash`, niente clone come punto di partenza.** Lo squash reciderebbe la parentela git col template (ogni aggiornamento tornerebbe a pretendere `--allow-unrelated-histories` e una riconciliazione dell'intero albero); il `merge` normale la conserva, così `git log --first-parent` resta pulito ma gli update restano indolori.
- **README (*Template vivo → Nascita*) e `DOCKER_README.md` allineati** allo stesso modello: la nascita non è più un clone ma un innesto via remote. Aggiunto l'avviso che il bottone GitHub **"Use this template"** non va usato per far nascere un figlio — riparte da un singolo *Initial commit* senza storia e lascia il progetto orfano del template. Solo documentazione: nessun cambiamento all'Engine o allo scaffold.
### Pubblicazione artifact-based: release su GHCR (+ immagini allegate), niente `git pull` in produzione

Finora la pubblicazione era source-based: sulla VPS serviva tutto il sorgente (`git pull`) e `scripts/deploy.sh` compilava le immagini sulla macchina di produzione a ogni deploy. Ora c'è un secondo modello, consigliato per la produzione, in cui la VPS riceve un artefatto già costruito invece del codice.

- Nuovo workflow `.github/workflows/Release di Produzione.yml`: su tag `vX.Y.Z` builda le immagini `frontend`/`backend`, le pubblica su **GHCR** (`ghcr.io/<owner>/<repo>-frontend|-backend`) e crea una **GitHub Release** con allegati un *deploy bundle* (i soli file di orchestrazione) e i `.tar.gz` delle immagini. L'identità/SEO del frontend è congelata come in locale: `BR1_PROJECT_JSON` dal `global-settings.json` committato, `FRONTEND_BASE_URL` dalla repository variable omonima (il dominio, non un segreto).
- Nuovo `scripts/deploy-release.sh` + override `docker-compose.release.yml`: in produzione fa lo swap **senza compilare**. Prende le immagini in **due modi** (sceglie da solo, forzabile con `--from-ghcr`/`--from-files`): **A)** `docker compose pull` da GHCR (deploy incrementali; `docker login ghcr.io` se privato); **B)** `docker load` dei `.tar.gz` scaricati/`scp` accanto allo script (nessun registry né login — comodo per repo/registry privati). Poi lo stesso preflight isolato con healthcheck + swap di `deploy.sh`.
- Guida operativa completa in **`RELEASE.md`** (inclusi repo/registry privati, PAT, fork). `scripts/deploy.sh` (source-based) resta valido e comodo per **test e sviluppo locale**, ma è sconsigliato in produzione.
- Nessuna azione per i figli che non pubblicano via CI: continuano con `scripts/deploy.sh`. Per attivare le release: impostare la repository variable `FRONTEND_BASE_URL` e taggare.

### Script di deploy spostati in `scripts/` e `.local` creato in automatico

Per snellire la root, `deploy.sh`, `deploy-release.sh` e `backup.sh` vivono ora sotto `scripts/` (accanto a `lib/` e `test/`). Gli script risalgono da soli alla root del progetto (cercano `docker-compose.yml`), quindi funzionano sia da `scripts/` nel repo sia dal deploy bundle dove stanno accanto al compose.

- **Breaking per i figli** che invocano gli script per path: `./deploy.sh` → **`./scripts/deploy.sh`**, `./backup.sh` → **`./scripts/backup.sh`** (cron di backup compreso). La UX sulla VPS del modello release è invariata: nel bundle lo script sta alla radice, si lancia `./deploy-release.sh`.
- **Comodità:** se manca `global-settings.local.json`, `scripts/deploy.sh` e `scripts/deploy-release.sh` lo **creano generando i segreti** (`SecretKey`/`ApiKeys`/`CryptoSecret`, come `setup.mjs`) ma con **`frontend.hostname` vuoto di proposito**: le chiavi sono boilerplate, il dominio è una scelta d'ambiente. Il deploy quindi **si ferma sul guard del dominio** finché non lo imposti — così il fail-closed sui valori vuoti (niente hostname ⇒ niente 421 al dominio reale) resta valido. Nessun valore finto dell'example (che aggirerebbe i controlli); niente sezione `Mail` (mailer spento finché non la aggiungi); porta con default `3000` (cambiala per il secondo progetto sulla stessa VPS). I **test**/CI restano invariati: senza `.local`, `scripts/lib/br1-config.sh` usa una API key effimera in memoria, senza scrivere file.

### La pagina di login è `noindex` per default (l'Engine sa qual è)

La pagina puntata dallo slot `loginPage` in `site.ts` non ha motivo di finire nell'indice dei motori né nel `sitemap.xml`: su un sito a pochi account (o a singolo amministratore, il caso d'uso nativo del template) è una porta di servizio, non contenuto da promuovere. Finora però il builder la trattava come una pagina pubblica qualunque e la includeva nel sitemap: il figlio avrebbe dovuto ricordarsi di marcarla `noindex` a mano.

- Il builder ora applica `noindex` **di default** alla pagina che è target dello slot `loginPage`: fuori dal `sitemap.xml` e con `X-Robots-Tag: noindex, nofollow` a runtime (stesso meccanismo delle pagine `requiresAuth`, senza però elencare il path in `robots.txt` — che lo rivelerebbe). Resta pubblica e SSR: il login funziona come prima. Il figlio non implementa nulla.
- È un **default, non un vincolo** (tri-stato): `otherSEO.noindex` non dichiarato ⇒ decide l'Engine in base al ruolo della pagina; dichiarato ⇒ comanda il figlio. Un sito con registrazione aperta che *vuole* il login indicizzabile mette `otherSEO: { noindex: false }` sulla pagina e torna nel sitemap — come per qualunque altra pagina.
- Nessuna azione per i figli: la pagina di login demo (`app.pages.ts`) non è stata toccata — eredita il default dall'Engine perché `loginPage` la referenzia già. Chi avesse già un `noindex` esplicito sul login mantiene la propria scelta.

### Fail-fast: uno slot che punta a una pagina inesistente ora è un errore, non un warning silenzioso

Uno slot di ruolo pagina (`loginPage`, `homePage`, `legalPages.*`) valorizzato ma che punta a un `PageType` non dichiarato in `pages` (o dichiarato ma `enabled: false`) veniva prima azzerato con un `console.warn` emesso solo in dev. In produzione era completamente muto. Per `loginPage` in particolare significava che ogni pagina `requiresAuth` finiva a `/error/401` col login irraggiungibile, senza un rumore. Incoerente col resto del builder, dove `PageType`/path duplicati e cookie policy mancante già lanciano.

- `sanitizePageRefs` → `validatePageRefs`: uno slot valorizzato ma irrisolto ora **lancia** a build/avvio (`assertSlotResolved`), con un messaggio che dice quale slot, quale `PageType` e come rimediare (dichiarare la pagina o rimuovere lo slot). Vale per tutti e tre gli slot, per coerenza.
- Copre anche il caso "pagina dichiarata ma `enabled: false`": un riferimento a una pagina spenta è comunque una configurazione rotta e va segnalata, non degradata.
- Nessun impatto su demo/eject: tutti gli slot risolvono già (le pagine legali sono auto-create dalla sezione policy, quindi registrate). Un figlio che si accorge dell'errore lo risolve una volta sola, a build, invece di scoprire in produzione che il login non redirige.

### DSL: `loginPage` unifica pagina e visibilità in navbar (`showLoginInHeader` esce dallo `shell`)

`showLoginInHeader` viveva nello `shell` insieme ai flag di presentazione (`showNav`, `showBrandIconInHeader`, `showNotifications`), ma non è la stessa cosa: quelli sono grafica pura (accenderli/spegnerli non cambia cosa è la voce), mentre esporre o no il login ne cambia la natura (nascosto è login per addetti che conoscono l'URL, esposto è login per tutti) ed è privo di senso senza una `loginPage`. Raggruppato per scopo invece che per area grafica, sta con la pagina di login, non con la navbar. È l'unico slot dove flag e pagina sono davvero accoppiati (a differenza di `homePage`/`showBrandIconInHeader`, indipendenti), quindi resta l'eccezione, non un pattern da propagare.

- `loginPage` accetta ora due forme: un `PageType` nudo, oppure `{ page: PageType; showInHeader?: boolean }` (vedi `LoginPageConfig`). Il caso semplice resta una riga; chi vuole il link in navbar usa la forma estesa. Il config risolto è invariato (`loginPage: PageType` + `showLoginInHeader: boolean`): navbar e user-nav non cambiano.
- **Default di `showInHeader`: `false`** (prima `showLoginInHeader` era `true`). Configurare `loginPage` serve prima di tutto al redirect delle pagine `requiresAuth` — è routing di autenticazione, non grafica; mostrare il login in navbar è una scelta in più, opt-in. Combinato col `noindex` di default, a zero-config il login è una porta di servizio (fuori dai crawler e fuori dall'header), coerente col caso d'uso primario del template.
- Demo (`site.ts`): `loginPage: { page: PageType.Login, showInHeader: true }` — espone il login per auto-documentarsi. `setup.mjs` (eject) aggiornato di conseguenza.

Per i figli esistenti (`site.ts` è Dominio): `shell.showLoginInHeader` non esiste più (errore di compilazione al merge, voluto). Migrazione: toglilo dallo `shell` e, solo se lo volevi a `true`, passa a `loginPage: { page: PageType.X, showInHeader: true }`; se era `false` (o assente e ti andava bene) basta `loginPage: PageType.X`. Nota: il default è passato da `true` a `false`, quindi un login prima visibile per sola omissione va ora reso esplicito.

### Fix: nascondere il login dalla navbar non nasconde più anche il logout

`showLoginInHeader: false` serve a togliere il link di login dalla navbar (caso tipico: la vetrina di un professionista, dove il login è una porta di servizio per l'admin, non una voce per i visitatori). Ma login e logout erano cablati nello stesso blocco di `user-nav.component`: appena si nascondeva il login spariva anche il logout, e siccome quello è l'unico punto di logout del template (la pagina `Impostazioni` demo è un placeholder), l'admin che si loggava per aggiornare i contenuti restava senza modo di uscire dall'header.

- Login e logout sono ora su assi indipendenti in `user-nav.component`: il **link di login** (stato sloggato) obbedisce a `showLoginInHeader`; il **logout** (stato loggato) compare sempre se esiste una `loginPage`, a prescindere dal flag — chi entra deve poter uscire, e quel bottone lo vede solo l'utente loggato, mai i visitatori.
- `navbar.component.hasAuthPage` ora è `loginPage != null` (non più `&& showLoginInHeader`): il toggler mobile compare anche quando l'unica voce dell'area auth è il logout, così su mobile resta raggiungibile.
- Default demo invariato (`showLoginInHeader: true`): la demo auto-documentante continua a mostrare il link di login. Una vetrina mette `false` e ora ottiene il comportamento coerente (login nascosto ai visitatori, logout disponibile all'admin).

### Nuovo: dati personali (export + diritto all'oblio) e servizio di cifratura generico

L'export e la cancellazione dei dati personali (GDPR artt. 15/17) sono un obbligo trasversale a qualunque progetto figlio raccolga dati personali, indipendente dal dominio: stessa categoria di "sicurezza per costituzione" del cookie consent o degli header di sicurezza, non una feature che ha senso lasciare interamente al figlio come un catalogo o un carrello. Il rischio da evitare era il pattern opposto: un metodo da ripetere in ogni controller di dominio (profilo, acquisti, ...) invece di un unico punto aggregato, come già avviene per l'identità del sito.

- **`IPersonalDataStore`** (`Engine/Privacy/`): contratto con due metodi, `ExportAsync`/`EraseAsync`, entrambi su `ClaimsPrincipal` — non su un subjectId già estratto, perché l'Engine non conosce (e non deve conoscere) la forma di `SessionInfo`, che è Dominio. Default `NullPersonalDataStore` (nessun dato), sostituibile in DI con lo stesso meccanismo di `IIdentityStore` (`TryAddSingleton`, vince l'ultima registrazione).
- **`EngineDataPrivacyController`** (`Engine/Controllers/`): un solo endpoint per l'intero sito, `GET`/`DELETE /me/data`. Eredita `EngineProtectedController`: richiede login e viene escluso dalla discovery quando il login è spento, senza flag dedicato (stesso meccanismo già in campo per `AuthController`/`ProtectedController`).
- **`IEngineCrypto`/`EngineCrypto`** (`Engine/Security/`): servizio "cappello" AES-256-GCM, non specifico dell'export — esposto come property ambient `Crypto` su `EngineApiController` (stesso pattern di `Notifications`/`BackgroundQueue`/`Delivery`), non iniettato nel costruttore: `EngineCrypto` lancia se `Security.CryptoSecret` è vuota, e un'iniezione nel costruttore la costruirebbe — quindi fallirebbe — a ogni richiesta del controller, anche in un'azione che non ha nulla da cifrare. Nonce casuale a ogni chiamata (mai deterministico, a differenza del gemello frontend `PreviewCrypto`, che lo deriva apposta dal payload per URL cacheable — qui il payload è spesso sensibile). Chiave derivata da `Security.CryptoSecret` con etichetta di domain-separation fissa.
- **`Security.CryptoSecret`**: nuovo campo, volutamente separato da `Security.Token.SecretKey` — riusare la stessa chiave per firmare JWT e per cifrare dati sarebbe riuso di materiale crittografico su due scopi diversi. `setup.mjs` lo genera già alla nascita del progetto (`randomBytes(32)`, come `Security.ApiKeys`), indipendentemente dal login; `deploy.sh` lo verifica come le altre chiavi prima di pubblicare.
- **`EngineProtectedController.CurrentSession<T>()`**: comodità per rileggere il payload di sessione senza ricordare la fonte (`User.GetSession<T>()`), stesso spirito di `CurrentLanguage` per la lingua. Resta generico: l'Engine non fissa la forma di `SessionInfo`. `ProtectedController.Ping()` (demo) aggiornato a titolo di esempio.
- **Semantica di `EraseAsync` fissata (solo doc, nessun cambio di codice)**: l'oblio include l'account stesso — credenziali e identificativi sono dati personali, un account superstite identificherebbe ancora la persona — salvo i dati con obbligo legale di conservazione, da scollegare/anonimizzare; il bottone "cancella il mio account" di una pagina profilo è `DELETE /me/data`, non un endpoint a parte, e non esiste (volutamente) un `IAccountService` dell'Engine: l'Engine non conosce la forma degli account, l'aggregazione sta nell'unica `IPersonalDataStore` del figlio. Documentato anche il caveat post-cancellazione: il JWT è stateless e resta valido fino a scadenza dopo il `204` → il frontend scarta il token (logout locale) e gli store trattano un `UserId` orfano come "nessun dato", non come errore; un'eventuale revoca server-side è un futuro seam dell'Engine.
- **`AccountService` + `AppPersonalDataStore` (Dominio, non Engine)**: la ricetta "implementa la tua `IPersonalDataStore`" diventa codice vivo del template. `Services/AccountService.cs` è l'unico posto del progetto che conosce gli account degli utenti: la verifica credenziali demo (hardcoded, fail-closed in Production) si trasferisce lì da `AuthController` — che ora delega e resta il punto HTTP — e la cancellazione account per l'oblio vive nello stesso file. `Store/AppPersonalDataStore.cs` (gemello di `AppIdentityStore`: vince sul default vuoto via DI) risponde dietro `GET`/`DELETE /me/data` e delega la parte account ad `AccountService`; oggi non ha dati propri (export `null`, comportamento invariato), ma il cablaggio privacy→account è già nella direzione giusta. Niente contratto engine-side di proposito: le firme parlano `SessionInfo` (Dominio), i confini contrattuali restano `EngineAuthController` e `IPersonalDataStore`. Entrambi registrati solo con `LoginEnabled`. Per i figli esistenti: `AuthController` e `Program.cs` sono Dominio (vince il figlio al merge) — un login già sostituito non viene toccato; il pattern si adotta per scelta.

Per i figli esistenti: `Security.CryptoSecret` va aggiunta a mano in `global-settings.local.json` (`openssl rand -base64 32`) solo se/quando si implementa davvero `IPersonalDataStore`. Con lo store di default (`NullPersonalDataStore`, nessun dato) `GET /me/data` risponde `{}` (`data` a `null`, omesso dalle opzioni JSON globali) senza mai risolvere `IEngineCrypto`: un figlio con login già attivo che fa il merge di questa versione non vede l'endpoint fallire per una chiave che, finché non implementa l'export, non gli serve.

### `PageType`: da enum unico a oggetto assemblato per aree (scala oltre le poche pagine della demo)

Un enum piatto in `site.ts` regge bene le poche pagine della demo, ma un progetto figlio che arriva a decine o centinaia di pagine si ritrova a scorrere e mantenere in ordine un unico blocco sempre più lungo, segnalato da un caso reale (100+ pagine su domini diversi). Valutate le alternative (namespace/sotto-enum annidati, enum multipli fusi in unione): entrambe rompono il tipo piatto unico che `getPath`/`addPage`/`[appPage]` si aspettano, e i secondi collidono anche silenziosamente, perché gli enum numerici ripartono tutti da 0 e finiscono per condividere la stessa chiave nella `Map` interna del builder.

- `PageType` è ora un oggetto `as const` di ID stringa (es. `'app.home'`), assemblato in `site.ts` per spread da più file — uno per area tematica sotto `pages/*.pages.ts` (la demo: `app.pages.ts`, `legal.pages.ts`). A poche pagine il pattern costa un file in più e nient'altro; a molte, ogni area si apre e si mantiene per conto suo. Stesse garanzie dell'enum (refactor-safe, TypeScript segnala ogni uso di un ID rimosso) — cambia solo il costrutto.
- Contratto fisso invariato: l'Engine importa `PageType` da `site.ts` per path e nome (vedi README § «Dominio a contratto fisso»), non per come è dichiarato — un enum, un oggetto o un re-export sono equivalenti dal suo punto di vista. Nessuna modifica alle firme dell'Engine.
- Il legale (`pages/legal.pages.ts`) ora porta anche `legalUpdated` (le date di "ultimo aggiornamento", prima hardcoded in `policy.component.ts`): tutto ciò che un figlio compila per il legale — ID, slot, date — vive in un solo file.
- `siteBuilder.ts` e la direttiva `[appPage]` avvisano ora in dev-mode quando uno slot (`loginPage`/`homePage`/`legalPages.*`), una voce di navigazione (`addPage`) o un link (`[appPage]`) puntano a un `PageType` non registrato — prima l'esito era silenzioso (slot azzerato, voce di menu scomparsa, link a `/`) e con un ID numerico il messaggio non sarebbe stato comunque leggibile.
- `setup.mjs` (eject) genera lo stesso pattern nel `site.ts` minimale, restando coerente con la demo.

Per i figli esistenti: `site.ts` è Dominio (vince il figlio al merge), quindi un enum numerico già in uso continua a funzionare invariato: la migrazione è per scelta, non forzata dal merge.

### Doc: tre snippet duplicati fra README e AGENTS.md, disallineati per drift

Controllati tutti i punti dove AGENTS.md e i README (frontend/backend) trattano lo stesso argomento, non per titolo di sezione ma per contenuto reale, per capire dove la separazione "README = cosa offre / AGENTS.md = ricetta pronta" (già dichiarata in apertura di AGENTS.md) fosse rispettata e dove no. La maggioranza dei casi era già corretta (es. "Aggiungere una pagina" e "JSON-LD" nel README frontend rimandano già ad AGENTS.md senza ripetere codice) o legittimamente complementare (tutorial esteso in un file, ricetta compatta nell'altro, non lo stesso testo due volte). Tre punti erano invece codice pressoché identico ripetuto in entrambi i file, senza alcun rimando fra loro, a rischio di andare fuori sincrono al primo refactor toccato da un lato solo:

- **`frontend/README.md` §"Aggiungere un Endpoint"** (ApiService): duplicava l'esempio `getArticolo`/`api_get` già in AGENTS.md. Ora rimanda lì, mantenendo i tre passi concettuali e la nota su `FormData` (uniche a questo file).
- **`AGENTS.md` §"Persistere dati lato client"**: la mappa `COOKIE_MAP` completa (con la variante `match: 'prefix'`) è coperta in modo più esteso nel README frontend — condensato a match del pattern già usato dalla ricetta gemella "Google Consent Mode v2" (solo la forma di chiamata `consent.set/get`, rimando al README per la struttura della voce).
- **`backend/README.md` §"Leggere la Sessione"**: aveva lo stesso codice di AGENTS.md ma, a differenza delle sezioni vicine ("Notifiche Realtime", "Task in Background"), mancava il rimando "Ricetta rapida" che quelle già usano — aggiunto per coerenza interna al file.

### `a11y-test.sh`: pagine auditate in parallelo (con un limite), Lighthouse resta seriale apposta

Valutato se applicare la parallelizzazione anche dentro i singoli script, non solo fra loro a livello di job CI. Risposta diversa per i due strumenti, verificata separatamente:

- **pa11y (`a11y-test.sh`): sì.** Misura struttura/DOM (axe-core/HTML_CodeSniffer), non tempi — la contesa di risorse fra pagine concorrenti rallenta ma non falsa l'esito. È anche il pattern che pa11y stesso documenta per il proprio tooling CI. Il browser persistente introdotto in precedenza ora audita le pagine con un **pool a concorrenza limitata** (nuovo `A11Y_CONCURRENCY`, default 3): abbastanza per un guadagno reale senza esaurire la memoria del runner aprendo troppe tab Puppeteer insieme. Ogni pagina bufferizza il proprio output e lo stampa tutto insieme, in ordine originale, a fine corsa — leggibile anche se le pagine finiscono in un ordine diverso da quello di partenza. Verificato in locale (8 pagine, backend/SSR reali): ~17.6s seriale → ~11.7s con concorrenza 3, stesso esito; verificato anche che i conteggi di fallimento restano esatti sotto concorrenza (3 pagine irraggiungibili in parallelo → 3 fallimenti contati, non un numero sballato da una race condition).
- **Lighthouse (`lighthouse-test.sh`): no.** È la guidance ufficiale del team Lighthouse: gli audit di performance misurano condizioni reali (`--throttling-method=provided`, già in uso qui), quindi Chrome in concorrenza sulla stessa macchina si contende CPU/rete e si falsano a vicenda i punteggi — non un rischio teorico, sconsigliato esplicitamente da Google. Parallelizzare lì reintrodurrebbe silenziosamente la flakiness appena eliminata (punteggi sbagliati anziché errori). Resta seriale.

### CI: accessibilità e Lighthouse non si bloccano più a vicenda nel job "Test live"

I due audit erano step sequenziali senza `continue-on-error`: se l'audit di accessibilità falliva, quello Lighthouse non partiva nemmeno: un push con un problema di accessibilità E uno di performance li segnalava uno alla volta, a colpi di push-e-riattendi (~7 minuti a giro) invece che in un solo run.

- Entrambi gli step ora hanno `continue-on-error: true` (girano sempre fino in fondo, indipendenti l'uno dall'altro) e un `id`. Un nuovo step finale "Esito test live" (`if: always()`) rilegge esplicitamente `steps.a11y.outcome` / `steps.lighthouse.outcome` e fa fallire il job se anche uno solo dei due non è `success` — `continue-on-error` a livello di step farebbe risultare lo step (e di riflesso il job, se non controllato) sempre verde anche a script fallito, quindi va riletto a mano, non lasciato al default.
- Notare per il futuro: GitHub ha introdotto step realmente paralleli in-job (`background`/`wait`/`parallel`, changelog 25 giugno 2026) che risparmierebbero anche il tempo — ma a due settimane dal rilascio la semantica di propagazione del fallimento non è ancora documentata nell'annuncio stesso: prematuro adottarla su una CI di template ereditata da ogni progetto figlio. Il pattern `continue-on-error` + `outcome` resta quello stabile, verificato.

### `backup.sh`: immagine Alpine pinnata (non più `:latest` implicito)

Il container effimero usato per comprimere i volumi (`docker run --rm ... alpine tar czf ...`) usava `alpine` senza tag, che Docker risolve in `:latest`. `backup.sh` è pensato per girare da cron ogni notte, senza controllo umano: una breaking change silenziosa nell'immagine `latest` romperebbe i backup senza che nessuno se ne accorga fino al giorno del ripristino, il momento peggiore possibile per scoprirlo. Pinnato a `alpine:3.22` (major.minor, non una patch esatta: riceve comunque gli aggiornamenti di sicurezza sullo stesso tag, verificato attivo su Docker Hub). Allineato anche l'esempio di ripristino nell'header dello script.

### CI: Lighthouse riusa un solo Chrome per tutte le pagine, invece di un avvio a testa

`lighthouse-test.sh` lanciava un Chrome a freddo per ogni pagina scoperta da `/health` (uno per URL, avviato e distrutto ogni volta). Con poche pagine costava solo tempo; ma la pressione su CPU/memoria del runner CI, già condiviso coi container backend/frontend sotto test, sale a ogni riavvio, terreno tipico per `NO_NAVSTART`/`NO_FCP` (la trace di performance viene registrata prima che Chrome sia davvero pronto a navigare): il rischio di flake cresce con ogni pagina aggiunta al sito, non solo con l'ultima.

- **Chrome persistente:** un solo processo headless avviato all'inizio dello script (porta di debug remota su una porta libera, verificata pronta via polling su `/json/version`), riusato per tutte le pagine passando `--port` a Lighthouse invece di `--chrome-flags` — il pattern che Lighthouse stesso raccomanda per audit multi-URL. Se `CHROME_PATH` non è risolto (bundled/npx) si ricade sul comportamento precedente, un avvio per pagina.
- **Retry mirato sui soli errori transitori:** `NO_NAVSTART`, `NO_FCP`, `NO_LCP`, `PAGE_HUNG`, `TARGET_CRASHED`, `PROTOCOL_TIMEOUT` e simili (sintomi di timing/risorse, non di una pagina rotta) vengono ritentati una volta prima di dichiarare fallimento. Errori deterministici (`DNS_FAILURE`, `INVALID_URL`, `ERRORED_DOCUMENT_REQUEST` — una 404 vera) restano fail-fast, senza retry sprecato: verificato che una pagina inesistente fallisce ancora al primo tentativo.
- **Verificato in locale** (server SSR reale + backend .NET reale, tutte le 8 pagine demo): stesso esito del comportamento precedente ma con un solo avvio Chrome invece di 8.

### CI: stesso trattamento per `a11y-test.sh` (pa11y) — un solo browser, non uno a pagina

Stesso pattern del punto sopra, stessa causa: la CLI pa11y invocata una volta a pagina apriva e chiudeva un intero Chromium ad ogni URL. L'API JS di pa11y espone per questo un'opzione `browser`: passandole un'istanza Puppeteer già avviata, pa11y apre solo una nuova tab per pagina invece di un intero processo, il pattern che pa11y stesso documenta per testare più URL in sequenza.

- Lo script ora genera un piccolo runner Node temporaneo (`frontend/.a11y-run-*.cjs`, autopulito a fine corsa) che lancia Puppeteer una volta sola e vi passa ogni pagina; l'output resta identico (stesso reporter `cli` di pa11y, stesso formato "OK/ERR" del resto della suite).
- **Fallback invariato:** se `pa11y` non è un pacchetto locale (npm ci non eseguito, si scarica al volo via `npx`) resta il vecchio comportamento CLI-per-pagina — percorso già degradato, non quello raccomandato.
- **Verificato in locale**, stessi 8 path: nessuna violazione, un solo avvio Chromium invece di 8; verificato anche il percorso di errore (pagina irraggiungibile → fallimento corretto, conteggio esatto) e quello di successo.

### Pulizia `.gitignore`: due pattern morti, mai stati corretti

Trovati controllando dove i due script sopra scrivono davvero i loro file temporanei: `frontend/lh-report.json` non ha mai corrisposto a nulla (il report è sempre stato nominato con PID, `lh-report-$$.json`, e scritto dalla working directory dello script, root del repo in CI, non `frontend/`) e `frontend/ssr-server*.log` non ha zero riferimenti in tutto il repo, nessuno script lo produce. Corretti in `lh-report-*.json` (radice, glob sul PID) e rimossa la voce morta.

### Navigazione SPA: focus e annuncio agli screen reader ad ogni cambio pagina

Un cambio pagina in una SPA non ricarica il documento: il browser non sposta da solo il focus né annuncia nulla, come farebbe con un normale link multi-pagina. Chi naviga da tastiera o screen reader restava "fermo" sul link appena attivato, dentro un contenuto ormai sostituito. Nessuna configurazione: vale su ogni pagina, presente e futura.

- **Approccio duale (best practice 2025/2026):** `AppComponent` ascolta `Router.events` (`NavigationEnd`, saltando il **primo** — il caricamento iniziale, dove il focus va lasciato dov'è il browser lo mette di default) e sposta il focus su `#main-content` (nuovo `tabindex="-1"`, programmaticamente focalizzabile senza entrare nell'ordine di tabulazione a schermo). In parallelo, una regione `role="status" aria-live="polite"` annuncia il nuovo titolo.
- **`PageMetaService.announcedTitle`:** nuovo signal, valorizzato dentro `setPageMeta()` con lo stesso testo già scritto nel `<title>` del browser — nessuna logica duplicata, un solo punto di verità per il titolo di pagina.
- **Perché entrambi:** il solo focus non basta — alcune combinazioni screen reader/browser (NVDA+Firefox, VoiceOver+Safari) non annunciano sempre in modo affidabile l'elemento appena focalizzato; la regione live è il backup.
- **Cambio lingua non innesca il focus:** `setLanguage()` non naviga (nessun `NavigationEnd`), quindi non sposta mai il focus — solo `announcedTitle` si aggiorna (il titolo tradotto viene comunque annunciato, utile di per sé).
- Verificato con Playwright (server SSR reale + backend .NET reale): caricamento iniziale non ruba il focus, navigazioni SPA successive (via `routerLink`, non full-reload) spostano correttamente il focus su `#main-content` e la regione live rispecchia il nuovo `document.title`.

### Quinta pagina legale: Dichiarazione di Accessibilità

`legalPages` supporta ora uno slot `accessibility`, sullo stesso identico meccanismo di `privacy`/`cookie`/`tos`/`legal`: nessuna pagina nuova da costruire a mano, stesso `PolicyComponent`, stessa interpolazione identità.

- **Rilevanza normativa:** dal 28 giugno 2025 l'European Accessibility Act (Direttiva UE 2019/882) riguarda anche i siti privati nello scope (e-commerce, fatturato >2M€ o ≥10 dipendenti; microimprese escluse) — ma con un adempimento diverso da quello della Pubblica Amministrazione. La PA resta sulla Legge 4/2004 (dichiarazione + obiettivi annuali via piattaforma AGID entro il 31 marzo); i privati seguono invece il D.Lgs. 82/2022 ("informazioni sull'accessibilità" ex Allegato IV, senza obiettivi annuali). Il Markdown demo copre il primo modello (più adatto a una pagina pubblica di trasparenza); quale regime si applica esattamente va verificato con un consulente legale.
- **`LegalPagesConfig`/`ResolvedLegalPages`:** nuovo campo opzionale `accessibility?: PageType | null` — slot facoltativo come `privacy`/`tos`/`legal` (nessun errore di build se omesso, a differenza di `cookie`).
- **`legal-pages.ts`:** nuova voce nel registry (`path: 'accessibilita'`, `markdownSlug: 'accessibility'`) — routing, sitemap, SEO e menu si cablano da soli, stesso meccanismo generico delle altre quattro.
- **Markdown demo generico** (`assets/legal/accessibility.{it,en}.md`): stato di conformità (WCAG 2.1 AA, lo standard già verificato in CI da `pa11y`), contenuti non accessibili, come è stata redatta, segnalazioni/procedura di attuazione — un template da compilare, non un modulo ufficiale né un testo legale pronto all'uso.
- **Demo e skeleton "eject" aggiornati in coppia** (`site.ts` e `MINIMAL_SITE_TS` in `setup.mjs`): stesso `PageType.AccessibilityStatement`, stesso posizionamento nel menu (`menuPolicy`, accanto a Privacy/Cookie).

### Ogni pagina sempre stampabile — resa pulita, niente bottone

Ogni pagina, presente e futura (anche una che il progetto figlio scrive da sé domani, es. un articolo, se il figlio è una testata giornalistica), stampa bene senza che nessuno debba configurarlo, e senza un bottone di stampa nel template: i browser espongono già la stampa in modo prominente (Ctrl+P, menu, condivisione), un bottone dedicato la replicherebbe soltanto: pratica ormai considerata superata (i redesign recenti tendono a toglierlo, tenendo solo il CSS di stampa). Un `@media print` condiviso e globale (`styles/engine/base/_print.scss`, non per-pagina, non un flag DSL, nessuna configurazione possibile, quindi nessuna svista possibile) ripulisce automaticamente qualunque pagina:

- **Via del tutto:** navbar, i FAB fissi (`app-back-to-top`, `app-cookie-banner` — pura UI, mai contenuto), lo sfondo smoke.
- **Forzato tema chiaro su `html`/`body`** (nero su bianco, `color-scheme: light`) a prescindere dal tema attivo — non solo su `.content-panel`, così copre anche le pagine senza pannello o full-bleed.
- **Pannello contenuti** spogliato dell'identità "da card" (sfondo/bordo/ombra/raggio/griglia): resta solo il contenuto.
- **Footer semplificato, non nascosto:** la riga di copyright/ragione sociale è informazione legittima su un documento stampato, quindi resta — via solo l'identità estesa (indirizzo/social/orari con l'eventuale accordion) e il menu di navigazione (link non cliccabili su carta).
- **`<details>` chiusi si aprono per la stampa** (i gruppi cookie della Cookie Policy, o qualunque `<details>` in un Markdown di progetto): un `<details>` chiuso non stampa il suo contenuto per comportamento nativo, corretto a schermo ma sbagliato sul "formato alternativo" — chi lo stampa deve vedere l'elenco completo, non intestazioni collassate senza modo di espanderle su carta. `AppComponent` ascolta `matchMedia('print')` (non `beforeprint`/`afterprint`: più affidabile in Safari) e riapre solo i `<details>` che erano chiusi, richiudendo solo quelli appena finita la stampa — uno che l'utente aveva già aperto a mano resta aperto anche dopo.

È anche il "formato alternativo" richiesto dalla Dichiarazione di Accessibilità. `app-print-action` (il componente azione, non montato di default da nessuna parte) resta disponibile per un'affordance di stampa puntuale su una pagina specifica, se un progetto la vuole: si auto-esclude sempre dalla propria stampa (`d-print-none` intrinseco).

- **Specificità CSS, non ovvio:** `app-navbar` applica `d-block` come host class; l'utility Bootstrap `.d-block{display:block!important}` ha specificità di classe (0,1,0), più alta del solo selettore di tag (0,0,1) — a parità di `!important` un semplice `app-navbar{display:none!important}` **perde**. Selettore composito `app-navbar.d-block` per pareggiare e vincere. Verificato con screenshot/PDF Playwright in `media: 'print'`, anche partendo da tema scuro (bug silenzioso: nessun errore, navbar/sfondo scuro restavano visibili in stampa finché non trovato così).
- **Verificato oltre la Cookie Policy** (pagine temporanee di stress-test, non committate): tutte e 5 le pagine legali in tema chiaro/scuro; `fitViewport:true` (niente `.content-panel`, navbar comunque nascosta in stampa); `showPanel:false`; 3 categorie cookie simultanee (tutte si aprono/richiudono correttamente); banner cookie non ancora risposto (resta escluso dalla stampa a prescindere dallo stato del consenso). Nessun bug emerso.

### Validazione: un unico modulo condiviso, e valuta/orari/telefono in fail-fast

- **Modulo `Validation` condiviso (frontend):** le regole prima sparse (validatori inline di `QrCodeService`, strip del telefono in `ContactUrl`) vivono ora in `core/engine/services/validation.ts` — un solo posto per `phone` (charset + numero singolo + forma dialabile `toDial` + `isE164` stretto), `email`, `url`, `iban`. Lo usano i builder di link (`ContactUrl`) e il generatore QR (`QrCodeService`); nessuna regex duplicata resta nel frontend. **Telefono, Opzione A:** la regola base accetta anche i nazionali (`06/1234567`); l'E.164 stretto (`isE164`) è un controllo *in più* solo dove serve un numero internazionale (WhatsApp/`wa.me`).
- **Contratto mirror-ato col backend:** `Validation.phone` rispecchia `ValidPhone`, `email`/`url` rispecchiano `MailAddress`/`Uri` dell'identità. Il backend valida alla fonte (fail-fast), il frontend riusa la stessa forma — due implementazioni di un'unica regola, una per tier (C# non condivide codice con TS).
- **Valuta validata ISO 4217:** `currency` era il gemello non validato di `nazione` — un codice sbagliato (`"Euro"`) veniva reso in EUR **in silenzio** (fallback nel `try/catch` di `formatCurrency`). Ora validata allo store con `RegionInfo.ISOCurrencySymbol` (insieme ISO 4217 dal framework, nessuna lista a mano): assente → EUR di default, presente ma invalida → errore. Il frontend formatta fidandosi (catch solo difensivo).
- **Orari, giorno fuori range:** il `JsonStringEnumConverter` accettava le stringhe numeriche (`"8"`) senza validare il range → `Enum.IsDefined` ora coglie un giorno inesistente.
- **`Intl.DateTimeFormat` dei nomi giorno:** aggiunta la guardia mancante (try/catch con fallback al locale di default) — era l'unica chiamata `Intl` su locale-da-config senza difesa.

### Cookie Policy: elenco a livelli, dichiarazione standard, gestione in-pagina

La pagina Cookie Policy passa da un elenco piatto (una card per voce, ingestibile oltre le ~200 voci) a un riepilogo a livelli allineato agli standard di settore (Cookiebot/OneTrust/CookieYes).

- **Elenco riepilogo-first:** le voci sono raggruppate per categoria in pannelli collassabili (`<details>` nativo, niente JS: come il banner), chiusi di default. L'header del gruppo fonde nome, conteggio e descrizione della categoria — spariscono i "quadrati" `{{cookieCategories}}` dal markdown demo (il token resta supportato). I nomi lunghi vanno a capo (`word-break`); l'elenco regge da 320px in su (stress-test su viewport/zoom/lingua).
- **Dichiarazione standard per voce:** oltre a nome/categoria/mezzo/descrizione, ora **Provider** (omesso = prima parte; valorizzato = terzo, con `providerUrl` opzionale → nome cliccabile alla sua policy) e **Durata** (dal mezzo, o `durationKey`, o default "1 anno" = Max-Age di `set()`). Nuovi campi opzionali `provider`/`providerUrl`/`durationKey` in `CookieConfig`.
- **Gestione consenso in pagina:** nuovo input `panelMode` sul cookie-banner → rende gli stessi controlli (toggle + accetta/rifiuta/salva) come blocco in-flusso, organico, in fondo alla Cookie Policy — per ri-gestire il consenso senza riaprire il banner. Mostrato **solo dopo** aver risposto (pre-consenso ci pensa il banner: niente due UI insieme).
- **"Come controllare i cookie":** sezione con le guide ufficiali dei browser (Edge/Chrome/Safari/Firefox/Opera), localizzate per lingua (Apple pretende il locale pieno, gli altri no — verificato sul campo).
- **"Ultimo aggiornamento":** data per pagina legale (dizionario per `PageType` nella PolicyComponent, hardcoded a mano), resa con `<time>` semantico e formattata per lingua via `Intl`.
- **A11y:** verificato con pa11y (WCAG 2.1 AA) su cookie/privacy/termini, anche coi gruppi espansi: nessuna violazione.

### Cookie banner: barra fissa full-width, pari peso Accetta/Rifiuta, consenso 180gg

Allineamento allo standard di settore 2026 (bottom-bar non modale, tre azioni a pari peso) e alle Linee guida del Garante Privacy.

- **Layout:** da card fluttuante centrata (max-width 1080px, radius 1.5rem) a barra fissa full-width agganciata ai tre bordi, come la maggior parte dei siti — niente più raggio, ombra verso l'alto per il distacco visivo dal contenuto.
- **Pari peso Accetta/Rifiuta:** i due bottoni condividono ora lo stesso stile `outline-secondary` — un "Accetta" pieno/verde contro un "Rifiuta" in outline è il dark pattern esplicitamente vietato dalla guidance EDPB sui banner cookie (pari prominenza visiva, non solo dimensione). "Salva scelte" resta evidenziato: non è un'alternativa accetta/rifiuta, conferma qualunque combinazione di toggle.
- **Memoria del consenso a 180 giorni** (`CookieConsentService.CONSENT_MAX_AGE_SECONDS`), non più 1 anno: oltre questa soglia il Garante richiede di riproporre il banner. `durationKey` dedicato in `CONSENT_COOKIE_MAP` così la Cookie Policy dichiara "6 mesi" invece di ereditare il default "1 anno".
- **ARIA:** `role="alert"` (implicitamente assertive) sostituito da `role="region"` + `aria-label` sul banner principale — non è un'interruzione urgente ma un landmark non modale, coerente con WCAG 2.2/ARIA per i consent banner.
- **Nuovo in `frontend/README.md`:** ricetta pronta (non attiva di default) per Google Consent Mode v2 — obbligatorio da marzo 2024 per chi usa GA4/Google Ads in UE. Quattro punti nel Dominio (stub di default in `index.html`, whitelisting CSP in `security-headers.json`, censimento in `cookie-registry.ts`, `effect()` di aggiornamento reattivo): l'Engine resta provider-agnostico, la ricetta si applica solo il giorno in cui Google viene davvero attivato.

### Consenso: censire una famiglia di chiavi Web Storage (`match: 'prefix'`)

- **Nuovo campo `match` in `CookieConfig`** (`'exact'` default | `'prefix'`): una **singola** voce del `COOKIE_MAP` può rappresentare un'intera **famiglia di chiavi** che condividono un prefisso. Serve per gli SDK di terza parte che scrivono più chiavi con **suffisso dinamico** (tipicamente derivato dal token/sessione, es. `sdk.telemetria:<hash>`, `sdk.telemetria.uuid:<hash>`) e che non si possono censire una a una.
- **Pulizia per prefisso alla revoca:** con `match: 'prefix'` la voce, quando la sua categoria è rifiutata, rimuove **tutte** le chiavi dello Storage che iniziano per la chiave della voce (prima si poteva togliere solo la chiave esatta, che con suffisso dinamico non matchava mai). Vale solo per il Web Storage (`storage: 'local' | 'session'`). Le **chiavi essenziali del motore** (`consent_log`, `bearerToken`) sono sempre saltate dalla scansione — un prefisso troppo largo non può cancellare la prova del consenso o la sessione.
- **Voce di sola-dichiarazione:** su una voce `prefix`, `set()` è un **no-op** (le chiavi reali le scrive l'SDK, non l'app): esiste per **elencare** la famiglia in policy e **pulirla** alla revoca. Il gating a monte resta a carico del progetto (caricare l'SDK solo dopo il consenso della sua categoria).
- **Generico, non legato a un fornitore:** l'Engine non conosce lo specifico SDK; il prefisso, il provider e la categoria li dichiara il figlio nel proprio `COOKIE_MAP`.

### Identità del sito centralizzata nell'Engine

L'identità del sito, dati legali/anagrafici, profili social del brand, natura dell'entità, è ora un sottosistema dell'Engine, sorgente unica per footer, pagine legali e SEO (JSON-LD).

- **Backend:** nuovo `IIdentityStore` (default `FileIdentityStore`, `AddTemplateIdentity`) + endpoint Engine `GET /identity`, che legge `data/identity.json`. Modello `SiteIdentity` (ex `UniversalLegalModel`), con `Social` (profili brand) e `Personal` (tipo entità). File assente → risposta `null`, niente errore.
- **Dato:** `data/irl.json` → **`data/identity.json`** (validato dallo schema engine `Engine/Models/Identity/identity.schema.json` via `$schema`). I social del brand vivono qui, non più in `global-settings.json`.
- **Frontend:** nuovo `IdentityService` (Engine, risorsa condivisa `identity()`, una fetch per lingua). `page-meta.service` deriva `sameAs`/`@type`/`twitter:site` dall'identità (runtime, risolta in SSR). Rimossi `site.social` e `site.personal` da `global-settings.json` / `SiteConfig` / `environment`.
- **Componente:** `app-profile-render` → **`app-identity-render`**, con input `[identity]` e flag `[showSocial]` (footer sì, pagine legali no).
- **Demo separata:** la galleria social (`GET /social`, `social.json`, pagina Social, `IContentStore`/`SiteService`) resta una demo a sé; il `setup.mjs` (eject) la brucia per intero, mentre l'identità sopravvive (il figlio riempie solo `identity.json`).

### Identità: orari strutturati, social URL-driven, JSON-LD compliant

- **Orari come lista di intervalli tipizzati:** `openingHours` in `SiteIdentity` è `List<OpeningHoursInterval>` — ogni voce `{ Day: DayOfWeek, Opens/Closes: TimeOnly }`. Chi sviluppa dichiara **col framework** (`DayOfWeek.Tuesday`, `TimeOnly`), senza stringhe magiche né conoscere schema.org; i cast li fa l'Engine (converter: sul filo è `{ day:"Tuesday", opens:"09:00", closes:"18:00" }`). Più voci sullo stesso giorno = più fasce (pausa pranzo). Il frontend **deriva** sia la resa leggibile (fonde i giorni con orari identici, "lun–ven 09:00–18:00") sia le `OpeningHoursSpecification` (`ContactPoint.hoursAvailable`) — dove `DayOfWeek` è già il nome `schema.org/Tuesday`, via la mappa scritta a mano. Sostituisce il vecchio testo libero `metadatiAggiuntivi.orariContatto`.
- **Social come lista di URL, con nome opzionale per il footer:** `SiteIdentity.Social` è una lista dove ogni voce è un URL (stringa nuda) **oppure** `{ url, name }`. Il `name` (anche localizzato `{it,en}`) è l'etichetta resa **solo nel footer** accanto all'icona — utile per distinguere più profili dello stesso social (es. "Instagram — sede IT" / "— sede EN"); icona (regex sull'URL) e `sameAs` JSON-LD usano solo l'URL. Il nome auto-dedotto usa il casing ufficiale (LinkedIn/WhatsApp/YouTube). Il `type` del componente resta override opzionale.
- **Entità brand JSON-LD più ricca:** aggiunti `address` (`PostalAddress` dalla sede) e `contactPoint` (`ContactPoint` con telefono/email + `hoursAvailable` + `availableLanguage` dalle lingue del sito) all'`Organization`/`Person`. Per l'`Organization` anche `legalName`/`vatID`/`taxID` da ragione sociale/P.IVA/CF (dati già presenti, ora emessi).
- **Valuta dichiarata, non dedotta:** nuovo `currency` (ISO 4217) in `SiteIdentity`; il capitale sociale si formatta con quella valuta nella lingua corrente (via `Intl`), togliendo l'EUR hardcoded. È il pattern "dichiara il fatto, deriva la forma" — l'identità (paese/valuta) è un fatto, il locale del visitatore decide solo il formato.
- **Composizione da più fonti:** `FileIdentityStore` ora ha l'hook `protected virtual ComposeIdentityAsync` (passthrough), e il template registra `Store/AppIdentityStore.cs` (**di proprietà del progetto**) dove il figlio fonde l'identità da fonti diverse dal file (DB/API) senza riscrivere la lettura.
- **Via di fuga JSON-LD (`extra`):** nuovo `Extra` (`Dictionary<string,object>`) in `SiteIdentity`, fuso nel nodo entità brand del JSON-LD. Permette qualsiasi proprietà schema.org non tipizzata (geo, foundingDate, campi di LocalBusiness…) senza toccare modello né adapter. È fuso **per ultimo**, quindi sovrascrive i default dell'Engine — incluso il `@type` (es. → `LocalBusiness`); restano riservati all'Engine solo `@context` e `@id` (perni del grafo). La validità schema.org è a carico del progetto.
- **Attività locale (`businessType` + `sedeOperativa`):** dichiarando `businessType` (sottotipo schema.org, es. `Restaurant`/`Store`/`LocalBusiness`) l'entità brand del JSON-LD diventa quel tipo invece di `Organization`, con `address` (dalla `sedeOperativa`, fallback `sedeLegale`) e `openingHoursSpecification` portati **sul nodo** — i segnali per le attività locali di Google. Gli orari, già tipizzati, restano invariati: per un'attività vanno sul nodo, altrove restano in `contactPoint.hoursAvailable`. La geo (lat/long) è opzionale per Google e si aggiunge via `extra`.
- **Rappresentante legale tipizzato:** `rappresentanteLegale` è un campo noto di `SiteIdentity` (anche localizzato), non più pescato da `metadatiAggiuntivi` per chiave magica (un typo lo faceva sparire). `metadatiAggiuntivi` resta sul modello ma **non è più reso** dall'identità: il render mostra solo dati noti/tipizzati.
- **Fix:** i badge booleani passano a `bg-*-subtle`/`text-*-emphasis` (WCAG-safe sul tema, risolve un contrasto 2.89:1).

### Localizzazione: codici dichiarati, cultura derivata via Intl (tutto front-end)

I codici lingua sono una dichiarazione semplice (2 lettere) in `global-settings.json` → `Localization`: sorgente unica, consumata in modo indipendente dalle due parti. Il backend li arricchisce nelle culture .NET tipizzate per i suoi usi (`UseRequestLocalization`, messaggi d'errore localizzati); il frontend deriva cultura e formattazione via `Intl` (ECMA-402/CLDR), senza chiamare il backend.

- **`LocalizationService` (frontend) è interamente client, via `Intl`.** Dai codici in config (`availableLangs`) deriva: locale corrente, formattazione (`formatter`: date, numeri, valuta, `regionName`), nomi giorno abbreviati (`Intl.DateTimeFormat`) e nomi nativi delle lingue (`Intl.DisplayNames`). Niente round-trip, sempre corretto (offline incluso), disaccoppiato da come il backend gestisce la propria cultura. `EngineCultures` (backend) resta per `UseRequestLocalization`.
- **`formatter` come facciata unica.** La formattazione culture-aware passa da `localization.formatter.*` (date/valuta/numeri/regioni): `Intl` è nascosto dietro, cambiare motore non tocca i chiamanti. `app-identity-render` non duplica più `Intl.NumberFormat`/`DisplayNames` né mappa `it→it-IT` a mano.
- **Selettore lingua:** mostra i **nomi nativi** ("Italiano"/"English") derivati via `Intl.DisplayNames`, non il codice in maiuscolo.
- **`Localization` in `global-settings.json` resta** la sorgente dei codici (letta anche dai consumatori sincroni a module-load: pagina cookie multilingua, fallback `pickLocaleText`, `RequestLocalization` backend).
- **Paese come codice ISO, nome dal framework:** `sedeLegale.nazione` passa da testo libero a **codice ISO 3166-1 alpha-2** (`"IT"`). Il footer ne deriva il nome localizzato con `Intl.DisplayNames` (il gemello JS di `RegionInfo`, come `Intl.NumberFormat` per la valuta); il JSON-LD `addressCountry` usa il codice (forma preferita da schema.org/Google). Il codice è **validato allo store con `RegionInfo`**: assente ⇒ omesso, presente ma non un codice ISO valido ⇒ **errore** (niente più tolleranza sul testo libero: `"Italia"` non è un codice). *Migrazione figlio: `"nazione": "Italia"` → `"nazione": "IT"`.*

### Lettura di global-settings.json tipizzata

- **Tipo `GlobalSettings` generato dallo schema:** la lettura del config nel frontend (`generate-statics`, `server-env`) passa da accesso a chiavi-stringa (`s['Localization']`) al tipo `GlobalSettings` **generato da `global-settings.schema.json`** (`json-schema-to-typescript`, `npm run generate:types`). Lo schema resta la **sorgente unica** (niente interfaccia scritta a mano: via il `Br1Json` partial); un typo di chiave è errore a `tsc`. Il tipo è un seed committato (lo schema non è nel build context Docker del frontend), rigenerato a mano quando cambia lo schema.

### Sicurezza: JSON-LD a prova di breakout, identità tollerante

- **JSON-LD XSS-safe:** gli script `application/ld+json` escapano `<`/`>`/`&` in `\uXXXX`, così nessun valore (identità, structured data di pagina, `extra`, dati da CMS/DB) può chiudere il `<script>` e iniettare markup. Vale per tutti i nodi del grafo; i parser decodificano gli escape, il dato resta valido.
- **Identità validata con le primitive del framework, non con regex a mano — e in fail-fast:** gli URL social via `Uri.TryCreate` (assoluto http/https; fuori `javascript:`/relativi/garbage), le **email/PEC** via `System.Net.Mail.MailAddress`, la **nazione** via `RegionInfo` (ISO 3166-1 alpha-2), gli **orari** tipizzati `TimeOnly` **+ giorno controllato in range** (`Enum.IsDefined`: un `"day":"8"` numerico fuori range, che il `JsonStringEnumConverter` accetterebbe senza validare, ora è errore). Il **telefono** è validato come **numero singolo**, sanificato alla fonte: nel footer diventa un link `tel:` cliccabile (non può puntare a due numeri) **e** un testo visibile. Due controlli: (1) l'intera stringa ammette **solo** cifre e separatori visivi (`^[+\d\s/().-]+$`) — niente lettere/testo/markup, che verrebbero conservati e resi; (2) ridotta a cifre + `+` (la forma con cui `ContactUrl.phone` costruisce l'href) dev'essere un unico numero E.164-plausibile (un solo `+` iniziale, 6–15 cifre). Così **spazi, `/`, trattini e parentesi in un numero solo restano validi** (`06/1234567`, `+39 06 1234 567` — che il vecchio `PhoneAttribute` rifiutava a torto), mentre **due numeri** (`06 111 / 06 222 333`), un secondo `+` o **caratteri estranei** vengono colti. Difesa a più strati: anche il footer sanifica (href ridotto alle sole cifre + sanitizer Angular sul `[href]`, testo escapato in interpolazione — nessun sink `innerHTML`), ma il dato entra già pulito. Principio: **l'identità è tutta opzionale, ma un dato *presente* deve essere valido.** Un campo assente resta assente (footer/JSON-LD omettono quel pezzo); un campo **presente ma malformato non viene più scartato in silenzio: lancia** — `identity.json` è config committata, un valore sbagliato è un errore da correggere, non da inghiottire. L'eccezione risale a `GET /identity` (500 loggato) e il **sito resta su**: il frontend legge l'identità come assente e footer/JSON-LD si nascondono da sé (stesso esito del file mancante, ma l'errore è rumoroso invece che invisibile). File `identity.json` **assente** ⇒ `null`, nessun errore (un sito senza identità è legittimo). Il frontend tiene comunque le sue guardie (`isHm` sugli orari) per il caso degradato. `extra` resta l'unico canale per dati off-schema.
- **`twitter:site` da parsing `URL`, non regex:** l'handle Twitter/X per `twitter:site` si estrae con la primitiva `URL` (host esatto + handle dal path), più robusta della vecchia regex sul testo dell'URL.

Migrazione per un figlio: rinomina `backend/data/irl.json` in `identity.json`, sposta dentro i profili social del brand (`"social": [ … ]`, lista di URL) e l'eventuale `"personal": true`; rimuovi `site.social`/`site.personal` da `global-settings.json`. La sezione `Localization` di `global-settings.json` resta (codici a 2 lettere): il backend la arricchisce nelle culture tipizzate per i suoi usi, il frontend deriva la cultura via `Intl`, niente da migrare lì.
