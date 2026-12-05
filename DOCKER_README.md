# Br1WebEngine - Docker Setup

Guida operativa per eseguire Br1WebEngine con Docker. Per architettura completa, DSL frontend e personalizzazione del progetto, vedi anche [README.md](README.md).

## Modello d'uso

Il template Docker e' progettato per essere riusabile su piu' progetti sulla stessa VPS. Ogni progetto derivato dal template viene eseguito in una propria cartella con un proprio `global-settings.json` e una propria porta.

### Inizializzazione (una volta, alla nascita del progetto)

La configurazione è divisa in quattro file per proprietario (i primi tre validati da `global-settings.schema.json` per l'autocomplete):

- **`global-settings.json`** — del **progetto**, committabile: identità e funzioni del sito (`project`, `Localization`, `site`, `Features`, `Api`, `Backup`, `Media`, `Notifications`, `Custom`); l'aspetto è del design system, in `site.ts`.
- **`global-settings.local.json`** — **gitignored**: pubblicazione e segreti del singolo ambiente (`frontend`, `backend`, `Security`, `Mail`, `ErrorReporting`, `deploy-istanza`).
- **`security-headers.json`** — del **template**, non si tocca: header di sicurezza fissi. Il Node SSR ne verifica lo sha256 all'avvio e si rifiuta di partire se è stato modificato a mano.
- **`security-headers.override.json`** — del **progetto**, committabile: estensioni dichiarative alla CSP (nuovi domini in `connect-src`/`img-src`/`frame-src`/...), senza toccare il file del template. Vedi [frontend/README.md](frontend/README.md) §"Estendere la CSP".

`scripts/deploy.sh` fonde i primi due e monta il risultato; backend e Node SSR lo leggono. La scorciatoia `node setup.mjs "Nome Progetto"` imposta il nome nel file di progetto e scrive il `.local` coi segreti generati.

### Avvio di un progetto derivato

Per il percorso guidato passo-passo vedi [QUICKSTART.md](QUICKSTART.md). Il meccanismo sotto: `./scripts/deploy.sh` legge `global-settings.json` e il `.local`, verifica la configurazione e avvia i container. Il file effettivo (i due fusi) viene montato read-only in entrambi i container (`/app/global-settings.json:ro`): cambiare i file e rieseguire il deploy basta per applicare la configurazione a tutti i livelli. Fa eccezione ciò che il build del frontend congela (`project`, `Localization`, `site`, `Features`, `Api`): un cambio lì vuole un nuovo build del frontend, che `deploy.sh` senza `--backend` fa già.

> Produzione vs test: `./scripts/deploy.sh` builda le immagini sulla macchina dove lo lanci, comodo per lo sviluppo locale e i test, ma sconsigliato in produzione. Per la produzione il modello consigliato è artifact-based: la CI builda le immagini a ogni tag e le pubblica su GHCR, la VPS le scarica con `./scripts/deploy-release.sh`. Niente sorgente, niente `git pull`, niente build in loco. Guida completa in [RELEASE.md](RELEASE.md).

### Esposizione dei servizi

- Ogni progetto espone il frontend su una porta host dedicata (`frontend.port`, es. `http://IP:3000`, `http://IP:3001`)
- L'indirizzo dell'host su cui Docker pubblica la porta lo decide `frontend.bind`: di serie `0.0.0.0`, anche con `Security.BehindProxy: true`. Un reverse proxy in un container (es. Nginx Proxy Manager) dalla sua rete non raggiunge il `127.0.0.1` dell'host: con il loopback il sito va in timeout o 504. Docker apre le porte pubblicate anche oltre il firewall dell'host (ufw compreso), quindi con `0.0.0.0` la porta si raggiunge anche da fuori, scavalcando il proxy. Per chiuderla: con un proxy nativo sulla stessa macchina (o in `network_mode: host`) `frontend.bind: "127.0.0.1"`; con un proxy in container l'indirizzo del bridge Docker (es. `172.17.0.1`), che il container raggiunge e da fuori no. Il bind su `127.0.0.1` isola davvero la porta da Docker Engine 28 in su: sotto, resta raggiungibile da chi sta sulla stessa rete locale, e il deploy lo avvisa
- Il backend puo' essere esposto impostando `backend.public: true` (richiede `docker-compose.backend-exposed.yml`), sull'indirizzo di `backend.bind` (stesso default)
- Frontend e backend comunicano sempre tramite rete Docker interna
- **Una istanza di backend per progetto.** Notifiche realtime, cache e revoca delle sessioni (`ISessionRevocation`, che respinge i JWT dopo la cancellazione dell'account) vivono nella memoria del processo backend. Un reverse proxy davanti, o il frontend su un'altra macchina, non cambiano nulla: la revoca sta dove si validano i token. Due istanze del backend dietro un bilanciatore invece non si vedono fra loro: prima di scalare così vanno sostituite con un backplane condiviso (Redis) le implementazioni in memoria, vedi [backend/README.md](backend/README.md) «Sostituire un servizio dell'Engine». Un server più grande è la strada prevista
- Davanti alle porte di solito c'è un reverse proxy della VPS (Nginx, Caddy…) che instrada per hostname. Il suo access log registra l'IP di ogni richiesta: è un dato di navigazione della Privacy Policy. I fatti del server (fornitore, paese, CDN, reverse proxy, log e loro durata, compresi quelli dei container, che il compose ruota per dimensione, `max-size` 10m e `max-file` 3, e per questo si dichiarano senza `conservazioneGiorni`: la Privacy dice che hanno dimensione limitata e ruotano) vanno in un file JSON per server, fuori dai progetti (es. `/home/deploy/hosting.json`, modello in `hosting-info.example.json`), e ogni progetto lo indica in `global-settings.local.json` con `frontend.hostingInfo` (relativo alla root del progetto, es. `../hosting.json`). Il deploy lo monta in sola lettura nel frontend; se il file indicato non c'è lo segnala e la Privacy usa il testo generico, se c'è ma non è valido il frontend non parte. La Privacy di ogni sito genera da lì la sezione "Dati di navigazione". Cambi la rotazione di Nginx (`rotate` in `/etc/logrotate.d/nginx`)? Aggiorni `conservazioneGiorni` in quel file e riavvii i frontend.

### Esempio: due progetti sulla stessa VPS

```text
/home/deploy/progetto-a/global-settings.json   →  project.name "Progetto A"  frontend.port 3000
/home/deploy/progetto-b/global-settings.json   →  project.name "Progetto B"  frontend.port 3001
```

Risultato:
- `http://IP:3000` → progetto-a
- `http://IP:3001` → progetto-b
- `COMPOSE_PROJECT_NAME` è derivato slugificando `project.name` (`Progetto A` → `progetto-a`)
- Volumi separati: `progetto-a_uploads-data`, `progetto-b_uploads-data` (naming automatico Docker Compose)
- Nessun conflitto di container

### Esempio: due installazioni dello stesso progetto (produzione e prova)

Due cartelle con lo stesso repo hanno lo stesso `project.name`, quindi lo stesso `COMPOSE_PROJECT_NAME`: senza altro, il deploy della seconda prenderebbe il posto dei container della prima e ne monterebbe gli stessi volumi, cioè i suoi dati. Si distinguono con `deploy-istanza` nel `global-settings.local.json` di una delle due (il `.local` è per installazione; nel file base, committato, la chiave è rifiutata):

```text
/home/deploy/mio-sito/global-settings.local.json        →  (niente deploy-istanza)                   frontend.port 3000
/home/deploy/mio-sito-prova/global-settings.local.json  →  "deploy-istanza": "prova"                 frontend.port 3001
```

Risultato:
- `COMPOSE_PROJECT_NAME`: `mio-sito` e `mio-sito-prova`
- Volumi, rete e immagini di prova separati (`mio-sito-prova_db-data`…), e `backup.sh` copia quelli della propria installazione
- Il nome mostrato sul sito resta `project.name` in entrambe: l'istanza cambia solo i nomi Docker
- Una porta diversa (`frontend.port`) e un dominio diverso (`frontend.hostname`) per ognuna; per un'istanza di prova, `SEO_NOINDEX=true` la tiene fuori dai motori di ricerca

Il nome lo calcola una funzione sola (`br1_compose_project_name` in `scripts/lib/br1-config.sh`): `deploy.sh`, `deploy-release.sh`, `backup.sh`, i test e la CI lo prendono da lì. Aggiungere `deploy-istanza` a un'installazione già pubblicata ne cambia il nome: il deploy successivo crea container e volumi nuovi, vuoti, e quelli vecchi restano dove sono finché non li sposti o li cancelli.

## File Compose

- **`docker-compose.yml`** — base: servizi, build, rete, volumi.
- **`docker-compose.release.yml`** — override di **produzione**: usa immagini pre-costruite da GHCR (`image:`) invece di ricostruire da sorgente (`build:`). Lo usa `./scripts/deploy-release.sh` (vedi [RELEASE.md](RELEASE.md)).
- **`docker-compose.backend-exposed.yml`** — opzionale: espone il backend verso l'host su `BACKEND_PORT` (quando `backend.public: true`)
- **`docker-compose.public-test.yml`** — overlay per simulare un reverse proxy pubblico davanti al frontend SSR (usato dai test a11y/Lighthouse via `scripts/test/public-test.sh`). Indicizzazione lasciata attiva (il test SEO/Lighthouse misura la pagina reale); per un'anteprima non-indicizzabile avviala con `PUBLIC_TEST_NOINDEX=true`

> Lo sviluppo locale non passa da Docker: si usa lo script del frontend (Angular dev server) + Visual Studio per il backend.

## Configurazione

Due file da modificare (il terzo, `security-headers.json`, è del template). Le chiavi e i vincoli
sono documentati in `global-settings.schema.json`: l'editor offre autocomplete e validazione.

> **Scorciatoia:** `node setup.mjs "Nome Progetto"` imposta il nome nel file di progetto e scrive
> `global-settings.local.json` coi **segreti già generati** (SecretKey JWT, API key), e spegne tutte le `Features` in `global-settings.json`.
> A mano: `cp global-settings.local.example.json global-settings.local.json` poi
> `openssl rand -base64 48` (SecretKey) e `openssl rand -base64 32` (ApiKey).

Al deploy, `scripts/deploy.sh` fonde `global-settings.local.json` sopra `global-settings.json` (merge
profondo; gli array come `ApiConfig.Keys`/`SupportedLanguages` vengono sostituiti), genera
`.br1-settings.effective.json` (gitignorato) e monta quello nei container. Il file nuovo sostituisce
quello in uso solo dopo un preflight riuscito: un deploy fallito lascia alla produzione, anche dopo un
riavvio del server, la configurazione con cui gira. Quando cambia un file montato (configurazione,
`security-headers.override.json`, `fonts/`, il file di `frontend.hostingInfo`) il deploy ricrea il container
che lo legge, anche con l'immagine invariata. Le sezioni di
`global-settings.json` che il build del frontend legge (`project`, `Localization`, `site`, `Features`, `Api`; mai il `.local`: niente segreti) passano
al build come ARG `BR1_PROJECT_JSON` e finiscono in `environment.ts`. Le calcola `br1_project_json` in
`scripts/lib/br1-config.sh`, la stessa funzione che usa la CI di release. Per questo stanno solo nel file base:
nel `.local` fermano build e deploy. Un `docker compose build` lanciato a mano, senza `BR1_PROJECT_JSON`, si ferma.
Da questo stesso JSON il generatore di file statici (`generate-statics.ts`) ricava lingua di default e
lingue supportate (sezione `Localization`) per SEO e `environment.ts`: non servono build-arg dedicati.

> Manca `global-settings.local.json`? Gli script di pubblicazione (`scripts/deploy.sh`,
> `scripts/deploy-release.sh`) lo generano da sé con i segreti (`SecretKey`/`ApiConfig.Keys`)
> ma lasciando `frontend.hostname` vuoto di proposito: le chiavi sono boilerplate, il dominio è una
> tua scelta consapevole. Il deploy si ferma finché non imposti il dominio (fail-closed:
> niente dominio ⇒ niente 421 al dominio reale), e la porta se hai altri progetti sulla stessa VPS.
> Il mailer resta spento finché non accendi `Features.Mail` e aggiungi la sezione `Mail`. Niente valori finti che aggirerebbero i
> controlli. (Nei test/CI invece si resta senza `.local`: `scripts/lib/br1-config.sh` usa una API key
> effimera, più valori usa-e-getta (SecretKey, Mail, WebhookUrl) per le funzioni accese in `Features`, senza scrivere file.)

### `global-settings.json` — progetto (committabile)

| Chiave | Default | Descrizione |
|---|---|---|
| `project.name` | `App` | Nome dell'app; mostrato in UI/manifest e slugificato in `COMPOSE_PROJECT_NAME` |
| `project.version` | `1.0.0` | Versione dell'app: meta `app-version`, manifest, rilevamento aggiornamenti |
| `project.lastModified` | data del build | Ultima modifica contenuti (`GG/MM/AAAA`): `<lastmod>` sitemap + `og:updated_time`. Bumpala a mano |
| `Localization.DefaultLanguage` | `it` | Lingua di default: codice a due lettere (ISO 639-1) **incluso in `SupportedLanguages`** |
| `Localization.SupportedLanguages` | `[DefaultLanguage]` | Lingue supportate, codici a due lettere; deve includere `DefaultLanguage`. Per ognuna servono i cataloghi i18n e i testi legali |
| `site.description` | — | Descrizione per-lingua `{ it, en, … }` (SEO, footer, social); build usa la lingua default, SSR localizza |
| `Api.Prefix` | `/api` | Primo segmento degli indirizzi delle API visti dal browser (un segmento, minuscolo). Letto da build, Node SSR, proxy di sviluppo e backend; come `Features`, nel `.local` o in una variabile d'ambiente ferma build, deploy o backend. Non deve coincidere con una lingua, una pagina, un percorso del server Node o una rotta del backend |
| `Backup.Retention` | assente | Quante copie tiene `scripts/backup.sh` (1-3650). Dichiararlo accende il backup prima di ogni pubblicazione del backend e la sezione «Copie di sicurezza» della Privacy Policy; vedi «Backup dei dati» sotto |
| `Media.WebOptQuality` | `85` | Qualità WebP (1-100) dei blob ridimensionati con `?webopt=true`, letta da backend e Node SSR |
| `Notifications.HeartbeatSeconds` / `ReconnectDelaySeconds` | `25` / `5` | Keep-alive e ritardo di riconnessione dello stream SSE delle notifiche: un proxy che chiude le connessioni inattive prima di 25 secondi vuole un heartbeat più basso. Fra 1 e 300: fuori, il backend non parte |
| `Custom` | `{}` | Valori liberi leggibili da backend (`IConfiguration["Custom:..."]`), Node SSR (`getBr1Settings().Custom`) e browser (`inject(APP_CUSTOM)`, sulle pagine rese dal server): niente segreti |
| `Features.*` | `false` | Interruttori booleani: `Login` (riservato agli amministratori), `PublicLogin` (link in navbar e parte `login` nella Privacy Policy, vince su `Login`), `Mail`, `ErrorReporting`, `Forms`. Vivono qui e in nessun altro file: il frontend li compila, il server SSR esce se il file montato diverge da quelli compilati, il backend non parte con una qualunque chiave `Features`/`Features__*` da variabili d'ambiente o riga di comando (qualunque valore), il deploy si ferma con `Features` nel `.local`. Chiave sconosciuta, maiuscole diverse o valore non booleano fermano il build. Acceso senza configurazione nel `.local` = backend e deploy si fermano; configurazione senza flag = funzione spenta |

> Struttura e aspetto (`navbar`, `footer`, `breadcrumb`, `tono`, `movimento`, `og`, l'effetto `smoke`, i colori `colori.brand`/`colori.sfondo`/`colori.palette`, il font) non stanno in `global-settings.json`: sono campi del design system attivo (`DesignSystemPreset`, `frontend/src/app/core/engine/design-system-presets.ts`), scelto o esteso in `frontend/src/app/site.ts` (`shell.designSystem`); vedi [frontend/README.md](frontend/README.md), capitolo «Design system e tema». Sono flag di `site.ts`, non estetici, `shell.showNotifications` e `isWebApp`; il link di login in navbar lo decide `Features.PublicLogin` in `global-settings.json`. L'icona di brand nella navbar è `ShellNavResolver.brandIcon` in `nav.ts`, dato risolto a runtime (SE mostrarla lo decide `marchio.icona` del design system). Tema e font si compilano al build: un cambio al design system vuole un nuovo build (o, in sviluppo, il riavvio del dev server).

### `global-settings.local.json` — pubblicazione + segreti (gitignored)

| Chiave | Default | Descrizione |
|---|---|---|
| `frontend.hostname` | `""` | Dominio pubblico senza schema. Deriva `FRONTEND_BASE_URL` e `NG_ALLOWED_HOSTS`. Senza hostname (né `NG_ALLOWED_HOSTS`) il Node SSR accetta gli host locali e nessun altro, ed è **fail-closed**: in produzione il traffico reale viene rifiutato con **421 Misdirected Request**. Per più domini, imposta direttamente `NG_ALLOWED_HOSTS` (vedi sotto) |
| `frontend.port` | `3000` | Porta host del frontend |
| `frontend.bind` | `0.0.0.0` | Indirizzo IPv4 dell'host su cui Docker pubblica `frontend.port`. Con un reverse proxy nativo sulla stessa macchina (o in `network_mode: host`) `127.0.0.1` chiude la porta a chi lo scavalca; con un proxy in un container, l'indirizzo del bridge Docker (es. `172.17.0.1`); con un proxy su un'altra macchina, `0.0.0.0` o l'indirizzo della rete interna. Un valore che non è un IPv4 ferma il deploy, che a ogni giro stampa l'indirizzo usato |
| `frontend.hostingInfo` | `""` | Percorso del file JSON coi fatti del server (hosting, CDN, reverse proxy, log), relativo alla root del progetto o assoluto: la Privacy Policy ne genera la sezione "Dati di navigazione". Vuoto, non indicato o assente = testo generico (il deploy e l'avvio lo segnalano); indicato ma non valido = il frontend si ferma. Schema in `frontend/src/app/core/engine/legal/hosting-info.schema.json`, modello in `hosting-info.example.json` |
| `backend.public` | `false` | `true` espone il backend sull'host (richiede `docker-compose.backend-exposed.yml`) |
| `backend.publicPort` | `null` | Porta host del backend, con `public: true` |
| `backend.bind` | come `frontend.bind` | Indirizzo IPv4 dell'host su cui Docker pubblica `backend.publicPort`, con `public: true` |
| `deploy-istanza` | assente | Nome di questa installazione, per averne più di una dello stesso progetto sulla stessa VPS: minuscole, cifre e trattini, grafia esatta. Nel file base è rifiutata. Vedi «Due installazioni dello stesso progetto» sopra |
| `Security.ApiConfig.Keys` | — | Chiavi API del backend (header `X-Api-Key`); il frontend usa `[0]`. In produzione almeno 32 caratteri ciascuna (il deploy lo verifica) |
| `Security.ApiConfig.RateLimiting.*` | vedi [backend/README.md](backend/README.md) | Soglie del rate limiter (globale 500 richieste in 60 s per IP, login 5 in 60 s), tetto degli stream di notifiche aperti insieme da un IP (`StreamConnections`, 20) ed `Enabled` per disattivarlo |
| `Security.CorsOrigins` | `[]` | Origini CORS ammesse |
| `Security.BehindProxy` | `false` (`true` nel `.local` di `setup.mjs` e dell'esempio) | `true` quando davanti al sito c'è un reverse proxy sulla stessa macchina (nativo o in un container). Decide di chi si fida il Node SSR per gli `X-Forwarded-*` (`trust proxy`: reti locali e private, invece di nessuno; `TRUST_PROXY` vince). Nel backend decide soltanto il gateway: gli `X-Forwarded-For`/`Proto` li accetta sempre dalla rete Docker del progetto (il Node SSR), e da un proxy dell'host verso il backend esposto solo con `true` |
| `Security.Token.SecretKey` | `""` | Segreto JWT: almeno 32 byte UTF-8, senza spazi o a capo ai bordi (rifiutata, non ripulita), diverso dal segnaposto dell'esempio. Requisito del login, che si accende con `Features.Login`/`PublicLogin`; stessa regola nel backend e negli script di deploy |
| `Security.Token.ExpirationSeconds` | `3000` | Durata dei JWT emessi (minimo 60) |
| `Mail.*` | — | Config SMTP del mailer (`Host`, `Port`, `Security`, `FromAddress`, `FromName`, `Username`, `Password`, più i tuning `TimeoutSeconds`/`MaxAttachmentBytes`/`VerifyRecipientDomain`): contiene segreti, vive qui. Requisito di `Features.Mail`: il mailer si accende con il flag più `Host`+`FromAddress`; spento, ogni invio risponde `503`. L'esempio (`global-settings.local.example.json`) include già un blocco SMTP, inerte finché `Features.Mail` è spento. Dettaglio dei campi in [backend/README.md](backend/README.md) (sezione Mailer) |
| `ErrorReporting.WebhookUrl` | `""` | URL di un webhook generico (POST JSON) a cui l'Engine segnala ogni bug vero o errore ≥500. Requisito di `Features.ErrorReporting`: senza il flag nessuna chiamata uscente. Nessun SDK di vendor: se punti più progetti sulla stessa VPS allo stesso webhook, il payload porta `project` per distinguerli. Dettaglio in [backend/README.md](backend/README.md) (sezione Error Reporting) |

> Header di sicurezza in `security-headers.json`. Gli header fissi rivolti al browser
> (X-Frame-Options, X-Content-Type-Options, Referrer-Policy, HSTS, Permissions-Policy, CSP) sono
> uguali per ogni progetto: vivono in `security-headers.json` (file del template, montato in
> entrambi i container e letto da backend e Node SSR). Appartiene al template, non al progetto figlio: lo riceve e lo aggiorna col merge dal template. Le
> estensioni del progetto (domini della CSP, voci della Permissions-Policy) vanno in `security-headers.override.json`. In
> `global-settings` resta la sicurezza del progetto e nient'altro: `ApiConfig`, `CorsOrigins`, `BehindProxy`, `Token`.

`BACKEND_ORIGIN` (`http://backend:8080`) resta una variabile d'ambiente del compose: è l'indirizzo Docker-interno del backend, non una scelta di configurazione utente. Stesso trattamento, direzione opposta, per `Frontend__Origin` (`http://frontend:3000`, sezione `Frontend` del backend, convenzione .NET `Frontend:Origin`): l'indirizzo Docker-interno del frontend, che serve a `SitemapNotifier` per invalidare la cache di `/sitemap.xml` dopo una scrittura su un catalogo `dynamicParams` (dettaglio in [backend/README.md](backend/README.md)).

### Variabili d'ambiente del frontend SSR (opzionali)

Variabili lette al boot dal container Node frontend (`frontend/src/app/core/engine/server/server-env.ts`). Non stanno in `global-settings.json`: si impostano nell'ambiente del container quando servono, altrimenti valgono i default. `docker-compose.yml` passa al container `NG_ALLOWED_HOSTS`, `TRUST_PROXY`, `PREVIEW_CRYPTO_SECRET`, `IMAGE_CACHE_DIR`, `IMAGE_CACHE_MAX_MB`, `IMAGE_JOBS_MAX` e `SEO_NOINDEX` dall'ambiente di chi lancia il deploy: si esportano prima del comando (`export TRUST_PROXY=1; ./scripts/deploy.sh`), e una variabile non esportata non arriva al container, che usa il default. Le altre il compose di serie non le passa: nel container valgono i loro default.

| Chiave | Default | Descrizione |
|---|---|---|
| `TRUST_PROXY` | da `Security.BehindProxy`: `loopback, linklocal, uniquelocal` se `true`, `false` altrimenti | Valore di Express `trust proxy`: `true`/`false`, un numero di hop, o una lista di reti/nomi (interpretati, non passati come stringa: `true` è il booleano). Lista ristretta (subnet private) per evitare lo spoofing di `X-Forwarded-Host`/`X-Forwarded-For` e il bypass dell'allowlist. A una richiesta che non arriva da un proxy fidato il Node toglie gli `X-Forwarded-*` prima del render |
| `PROXY_TIMEOUT_MS` | `30000` | Timeout (ms) delle chiamate proxy `/api/*` verso il backend (non per gli stream delle notifiche, inattivi per natura fra un evento e l'altro) e di ogni richiesta HTTP fatta durante il render sul server: oltre, la pagina esce con l'errore e «Riprova», come un 504 |
| `PREVIEW_CRYPTO_SECRET` | `""` | Chiave AES-GCM per cifrare i payload og:image di `/cdn-cgi/preview`. Se vuota, la chiave ricade sull'**API key server-side** (`Security.ApiConfig.Keys[0]`, un segreto → i blob restano non falsificabili) e, in sua assenza, su `appName:version`. Impostala per disaccoppiare la firma delle anteprime dalla rotazione delle API key |
| `NG_ALLOWED_HOSTS` | — | Allowlist host SSR, lista separata da virgole. Con il deploy **si somma a `frontend.hostname`**: `export NG_ALLOWED_HOSTS=miodominio.it` prima di `./scripts/deploy.sh` aggiunge il dominio nudo accanto a `www.miodominio.it` (utile per multi-dominio). Se né questa né l'hostname sono valorizzati, fallback fail-closed agli host locali → gli host reali ricevono `421` |
| `IMAGE_CACHE_DIR` | `/app/cache` nel compose (fuori da Docker: `<temp di sistema>/…`) | Cartella dei thumbnail di `/cdn-cgi/asset` e `/cdn-cgi/preview`. Nel compose sta sul volume `<progetto>_image-cache`: resta fra i riavvii e si svuota da sola quando parte una nuova versione (un deploy). Fuori da Docker vive nella temp, isolata per progetto, e riparte fredda a ogni riavvio |
| `IMAGE_CACHE_MAX_MB` | `500` | Cap della cache immagini su disco; oltre la soglia uno sweep LRU ogni 6 ore la riporta al 90% del cap |
| `IMAGE_JOBS_MAX` | `max(2, CPU disponibili)` | Tetto di concorrenza sui job `sharp` (decode/resize) di `/cdn-cgi/asset` e `/cdn-cgi/preview` — indipendente dal cap di dimensione sopra. I job eccedenti aspettano in una coda FIFO interna (non bounded, nessun timeout): su cache fredda con tante immagini nella stessa pagina, un ritardo di caricamento silenzioso invece di un errore. Dettaglio in [frontend/README.md](frontend/README.md) |
| `SEO_NOINDEX` | `false` | Se `true` (`1`/`yes`/`on`), rende l'intero deploy **non indicizzabile**: `X-Robots-Tag: noindex, nofollow` su ogni risposta + `robots.txt` dinamico `Disallow: /`. Per staging/anteprima dietro lo stesso reverse proxy della produzione. **Lascialo spento in produzione (default).** Su un deploy si imposta come passthrough prima del comando: `export SEO_NOINDEX=true; ./scripts/deploy.sh` (stessa convenzione di `Mail__Password`). L'overlay `docker-compose.public-test.yml` lo lascia spento (così il test SEO/Lighthouse è significativo); per un'anteprima non indicizzabile avviala con `PUBLIC_TEST_NOINDEX=true` |
| `FONTS_DIR` | `/app/fonts` | Cartella in cui il server cerca i file dei font custom dichiarati nel gruppo `font` del design system attivo (`principale`, `mono`, `titoli`, `aggiuntivi`) (vedi sotto). Il default coincide già col mount point Docker; da impostare per uno sviluppo locale con un percorso diverso |
| `SITEMAP_MAX_URLS` | `50000` | Quanti URL al massimo in un file sitemap: oltre, `/sitemap.xml` diventa un indice di `/sitemap-N.xml`. Il valore va da 1 a 50.000 (il limite del protocollo); uno fuori intervallo vale 50.000. Si abbassa per file più piccoli da generare e da leggere. Dettaglio in [frontend/README.md](frontend/README.md) «sitemap.xml» |
| `SITEMAP_CACHE_TTL_MS` | `604800000` (7 giorni) | TTL della cache in-process di `/sitemap.xml` per le pagine con `dynamicParams`. Alto perché non è il meccanismo primario di aggiornamento: l'invalidazione vera arriva on-demand dal backend (`SitemapNotifier`, `POST /internal/revalidate-sitemap`) dopo una scrittura su un catalogo dinamico — questo TTL è il fallback se quella notifica si perde. Dettaglio in [frontend/README.md](frontend/README.md) |

### Variabili d'ambiente del backend (opzionali)

Stessa logica del frontend sopra: non stanno in `global-settings.json`, si impostano nell'ambiente del container quando serve, altrimenti valgono i default.

| Chiave | Default | Descrizione |
|---|---|---|
| `BLOB_WEBOPT_CACHE_MAX_MB` | `500` | Cap della `MemoryCache` in-process che tiene i blob ridimensionati/riconvertiti al volo (`GET /blob/{slug}?webopt=true`) — dedicata, separata dalla `IMemoryCache` condivisa usata per i JSON di config. Superato il tetto, l'eviction è automatica (nativa di `MemoryCache`, non uno sweep a orario come `IMAGE_CACHE_MAX_MB`). Dettaglio in [backend/README.md](backend/README.md) § `EngineBlobController` |

### Font custom (opzionale)

Il container frontend ha già installati gli 11 font del catalogo `SystemFont` (Roboto, Noto, Liberation, DejaVu, Open Sans, JetBrains Mono e varianti): un `SystemFont` in `font.principale` funziona senza file da montare. In sviluppo su Windows, fuori dal container, quei font non sono installati: le URL `/cdn-cgi/font/<Nome>/…` rispondono 404 e il browser usa il font di ripiego, com'è normale.

Per un font tuo metti il file in `./fonts` (host, accanto a `global-settings.json`), poi dichiaralo nel gruppo `font` del patch di `extendDesignSystem` del design system attivo (come `principale`, `mono`, `titoli` o fra gli `aggiuntivi`): un `CustomFontDef` pieno, scritto lì direttamente (`{ key, faces }`, `faces` almeno la regular, `family` facoltativa): `font: { principale: { key: 'brand', faces: ['MiaFont.woff2'] } }`. `file` è un nome nudo (`.ttf`, `.otf`, `.woff`, `.woff2`), senza cartelle. `docker-compose.yml` monta quella cartella read-only su `/app/fonts`. Senza font in `font.principale` resta lo stack di font di sistema. La cartella è in `.gitignore`: un font a pagamento di norma non si può ridistribuire, e versionarlo in un repo lo ridistribuisce; sul server il file si copia a mano, come il `.local`. Un font libero (OFL, Apache) si versiona file per file con `!/fonts/MiaFont.woff2` nel `.gitignore` del progetto. Un file dichiarato ma assente dalla cartella, o che non si apre come font, ferma l'avvio del container frontend con l'elenco delle facce mancanti (`OG_FONTS_STRICT=1`, nel Dockerfile): il sito non parte con un font diverso da quello dichiarato.

Il font vale per il sito e per le immagini Open Graph (`/cdn-cgi/preview`), in ogni formato, WOFF2 compreso: le immagini lo disegnano con un canvas (`@napi-rs/canvas`) che registra il file così com'è, senza conversioni né fontconfig, e misura il testo nello stesso font. Le emoji dei titoli escono a colori (Noto Color Emoji, già nell'immagine). I font si registrano una volta per processo: dopo aver sostituito un file nella cartella, riavvia il container frontend. Per un percorso host diverso da `./fonts`: `export BR1_FONTS_DIR=/percorso/font; ./scripts/deploy.sh`. Dettagli (ruoli e `font.aggiuntivi`, `og.testo` per personalizzare l'immagine OG) in [frontend/README.md](frontend/README.md), capitolo «Design system e tema».

## Sviluppo locale

Lo sviluppo non passa da Docker. `global-settings.local.json` (`SecretKey` per il login demo acceso in `Features`, API key per il proxy del dev server) lo genera `setup.mjs`, e se manca lo crea da sé il primo che parte fra `generate:statics` e il backend in Development. Si avviano i due progetti separatamente:

```bash
# Backend (.NET 9)
cd backend && dotnet run        # oppure Visual Studio

# Frontend (Angular 22)
cd frontend && npm install && npm run start
```

Il frontend si connette al backend tramite proxy. `npm run start` (come `dev`, `build` e `watch`) esegue prima `npm run generate:statics`, che compila il tema e l'elenco dei testi legali: un `ng serve` lanciato a mano vuole prima quel comando. Il tema si compila all'avvio: cambiato il design system (colori compresi) o i file in `src/assets/legal/`, riavvia il dev server. Docker resta per la pubblicazione e per i test simili alla produzione.

## Pubblicazione (`scripts/deploy.sh`)

> In produzione il modello consigliato è artifact-based (`scripts/deploy-release.sh`: la CI builda le immagini, la VPS le scarica; vedi [RELEASE.md](RELEASE.md)). `scripts/deploy.sh` qui sotto è source-based (builda sulla macchina): ottimo per test e sviluppo locale. I due condividono preflight, guard e swap; cambia chi costruisce le immagini.

```bash
# Configurare global-settings.local.json con i valori del progetto, poi:
# (se manca, lo script lo genera con le chiavi e hostname VUOTO: imposti tu il dominio)
./scripts/deploy.sh                # pubblica frontend + backend
./scripts/deploy.sh --frontend     # il frontend e basta
./scripts/deploy.sh --backend      # il backend e basta
./scripts/deploy.sh --no-cache     # rebuild immagini ignorando la cache Docker (combinabile coi flag sopra)
./scripts/deploy.sh --no-backup    # pubblica anche se il backup prima del rilascio non riesce (vedi «Backup dei dati»)
```

In produzione:

- **Frontend** su `http://localhost:FRONTEND_PORT`
- **Backend** privato per default (per esporlo: `backend.public: true` in `global-settings.local.json`)

Frontend e backend sono disaccoppiati: puoi pubblicarli insieme o uno alla volta (`--frontend`, `--backend`). Un deploy parziale sostituisce il servizio scelto e non la sua dipendenza (`up --no-deps`: `--frontend` non ricrea il backend, che non passerebbe dal backup). Dopo, l'altro lato, se gira, viene ricreato con la stessa immagine quando i file montati sono cambiati (chiave API, `Api.Prefix`); se il frontend compilato non coincide più con `Features` o `Api.Prefix`, non riparte e va ripubblicato. Con `deploy-release.sh` invece l'altro lato non si tocca: resta all'immagine in esecuzione e non viene ricreato: non rilegge i file montati: un cambio che lo riguarda vuole un deploy completo (vedi [RELEASE.md](RELEASE.md)). Il backend è privato o pubblico secondo `backend.public`.

> Guard segreti (automatico, lo stesso in `scripts/deploy.sh` e `scripts/deploy-release.sh`): al deploy si verifica che non siano rimasti i segreti segnaposto/deboli di default. Il deploy si ferma con un messaggio esplicito (e il comando `openssl` per generarne uno sicuro) se `Security.ApiConfig.Keys` è vuoto o contiene `frontend`, il segnaposto dell'esempio o chiavi sotto i 32 caratteri; se `frontend.hostname` è ancora quello dell'esempio (`miodominio.it`, `example.com`); se `Mail.Password` è il segnaposto con `Features.Mail` acceso; e, solo col login acceso (come il backend), se `Security.Token.SecretKey` è il segnaposto dell'esempio, ha spazi o a capo ai bordi o è sotto i 32 byte UTF-8. I segreti si generano con `openssl rand -base64 48` (JWT) e `openssl rand -base64 32` (API key). Si ferma anche se una funzione è accesa in `Features` senza la sua configurazione (`SecretKey`, `Mail.Host`/`FromAddress`, `ErrorReporting.WebhookUrl`).

> Guard pubblicazione (automatico): due errori silenziosi tipici dietro reverse proxy, intercettati prima della build:
> - **`frontend.hostname` mancante** → il deploy si ferma. Senza hostname l'SSR è fail-closed e risponderebbe 421 al dominio reale (e sitemap/canonical/og userebbero `example.com`); insidioso perché l'healthcheck del preflight gira su `localhost` e passerebbe: il deploy sembrerebbe riuscito mentre il sito è irraggiungibile dal dominio vero.
> - **`Security.BehindProxy` non `true`** → avviso non bloccante: dietro nginx il Node SSR non si fiderebbe degli `X-Forwarded-For` del proxy, e il rate limiter conterebbe tutti gli utenti come un unico IP (quello del proxy), condividendo lo stesso budget di 500 req/min; in più le porte uscirebbero su `0.0.0.0`. Impostalo a `true` se usi un proxy; ignora l'avviso se esponi il sito senza proxy.
> - **Porta su `127.0.0.1` con Docker Engine sotto la 28** → avviso non bloccante: lì il bind su loopback non isola la porta dalla rete locale. Aggiorna Docker.

> Checklist di pre-lancio (automatico, non bloccante): promemoria incorporati nello script invece che in un documento a parte — un file che nessuno riapre non serve a niente il giorno del deploy vero. Avvisa (senza fermarsi) se `project.name` è ancora il default `"App"`, se `backend/data/identity.json` è ancora l'identità di esempio del template (Esempio S.r.l., `@esempio.it`: finirebbe in footer, pagine legali, JSON-LD e `security.txt`), e se non ha nome e recapito del titolare del trattamento (la Privacy Policy composta dall'Engine resta senza titolare; se l'identità arriva da un `IIdentityStore` o la Privacy è un testo tuo, ignoralo). `deploy-release.sh` verifica `project.name` e basta: nel modello artifact-based non c'è sorgente sulla VPS, `identity.json` non è lì da controllare.

> Password SMTP fuori dal disco: `docker-compose.yml` dichiara un passthrough `Mail__Password` (convenzione .NET: `Mail:Password`). Esportandola nell'ambiente prima del deploy (`export Mail__Password='...'; ./scripts/deploy.sh`), il backend la legge con precedenza sul JSON montato e la password non finisce mai nel file su disco. Se la variabile non è impostata vale il valore (eventuale) di `Mail.Password` nel `.local`.

Il frontend gira su Node SSR: serve l'app Angular e proxya `/api/*` al backend sulla rete Docker interna, iniettando l'API key lato server.

> `security-headers.override.json` si monta senza che Docker lo crei (`create_host_path: false`): se manca, il deploy scrive un file vuoto `{}` (la CSP resta quella del template). Una **cartella** con quel nome, rimasta da un deploy vecchio (quando il mount di un file assente la creava), ferma il deploy: va tolta a mano e sostituita col file del progetto, o con `{}`.

> Utenti dei container: il codice delle immagini è di root, in sola lettura per l'utente che le fa girare. Il backend (`appuser`, UID 1000, invariato perché proprietario dei volumi esistenti) scrive solo in `/app/uploads` e `/app/db`; il frontend (`app`, UID/GID 10001) scrive solo nella cache delle immagini, sul volume `<progetto>_image-cache` montato in `/app/cache`. Il compose monta i container in sola lettura (`read_only: true`) con `/tmp` in memoria: un dato del progetto va in una sottocartella di `/app/db`, mai altrove nel filesystem del container, dove la scrittura fallisce con `Read-only file system`. Un volume diverso montato per `IMAGE_CACHE_DIR` va reso scrivibile dall'UID 10001.

Come funziona `scripts/deploy.sh`, in breve:
1. **Build + preflight isolato**: costruisce le nuove immagini (incluso `npm run lint`, con `--pull`: le immagini base `node` e `dotnet` si riscaricano invece di restare vecchie in cache) e le avvia in una **copia usa-e-getta su porte effimere** (`FRONTEND_PORT=0`/`BACKEND_PORT=0`: niente collisioni con la produzione), attendendo che diventino **sane** tramite gli HEALTHCHECK dei Dockerfile (`--wait`). Se la build non compila **o** non parte sana, ci si ferma qui e il sito attuale **resta intatto**.
2. **Swap**: se il preflight è verde, e in nessun altro caso, `docker compose up -d --wait` sostituisce i container di produzione (immagini riusate dalla cache, ricontrollo salute sulle porte reali). Se la nuova build parte male il sito resta quello di prima; lo scambio riuscito ricrea i container, con qualche secondo di interruzione e la chiusura degli stream di notifiche aperti.
3. **Porte**: se una porta è occupata da un altro progetto, `scripts/deploy.sh` lo **segnala** soltanto e prosegue (è Docker a riportare l'eventuale errore di bind). Nessun container viene fermato automaticamente.

La suite di qualità (lint, i18n, type checking, dipendenze circolari, accessibilità WCAG, Lighthouse) non è rieseguita da `scripts/deploy.sh`: gira in CI (push al branch di default del repo e a `fix/**`, pull request). In locale, on-demand: `./scripts/test/run-all.sh`.

## Test pubblico dietro reverse proxy

Per riprodurre in locale la catena reale `browser -> reverse proxy -> frontend SSR -> backend` usa l'overlay dedicato (`docker-compose.public-test.yml`) tramite lo script, che ricava da sé `FRONTEND_PORT` e il file di impostazioni effettivo:

```bash
bash scripts/test/public-test.sh
```

I comandi `docker compose` scritti a mano partono solo dopo aver caricato la configurazione, perché `docker-compose.yml` richiede `FRONTEND_PORT` e il frontend richiede le chiavi API del file effettivo (`BR1_SETTINGS_FILE`):

```bash
source scripts/lib/br1-config.sh; br1_load_config
docker compose -f docker-compose.yml -f docker-compose.public-test.yml up -d --build
```

URL di test predefinito:

- `http://localhost:8088`

Cosa simula:

- browser che parla con un hostname pubblico
- reverse proxy che inoltra `Host`, `X-Forwarded-Host`, `X-Forwarded-Proto` e `X-Forwarded-Port`
- frontend SSR che valida l'host autorizzato
- proxy `/api/*` del frontend verso il backend interno Docker

Smoke test utili:

```bash
curl -i http://localhost:8088/health
curl -i http://localhost:8088/
curl -i http://localhost:8088/api/health
```

Script pronto (alza lo stack dietro il proxy e lo lascia su):

```bash
bash scripts/test/public-test.sh
# poi, con lo stack ancora su:
bash scripts/test/live-test.sh http://localhost:8088
```

Per cambiare dominio/porta simulati senza toccare i file:

```bash
source scripts/lib/br1-config.sh; br1_load_config   # FRONTEND_PORT e BR1_SETTINGS_FILE
PUBLIC_TEST_PORT=9090 \
PUBLIC_TEST_BASE_URL=http://miosito.localhost:9090 \
PUBLIC_TEST_ALLOWED_HOSTS=miosito.localhost \
docker compose -f docker-compose.yml -f docker-compose.public-test.yml up -d --build
```

In alternativa, `public-test.sh` espone gli stessi parametri come flag (più comodo delle env var `PUBLIC_TEST_*`):

```bash
bash scripts/test/public-test.sh --public-host miosito.localhost --public-port 9090 --no-cache --down-after
```

- `--public-host` (default `localhost`) e `--public-port` (default `8088`) impostano host/porta simulati
- `--no-cache` ricostruisce le immagini da zero
- `--down-after` spegne lo stack al termine

Per verificare che il problema sia l'host check SSR, si prova intenzionalmente un host non autorizzato:

```bash
curl -i http://127.0.0.1:8088/avventura/poveri-maschi -H "Host: host-sbagliato.localhost"
```

In quel caso il frontend dovrebbe loggare il rifiuto dell'host e smettere di trattare la chiamata come pubblica e valida.

### Esporre il backend

Imposta `backend.public: true` (e `backend.publicPort`) in `global-settings.local.json`. `scripts/deploy.sh` ne deriva l'esposizione e applica l'overlay `docker-compose.backend-exposed.yml`.

Nota: la porta pubblicata riguarda la porta sull'host e nient'altro. Il container backend continua ad ascoltare internamente su `8080`: l'overlay `docker-compose.backend-exposed.yml` mappa `bind:publicPort:8080` (`backend.bind`, di serie `0.0.0.0`).

### Controlli all'avvio

`scripts/deploy.sh` verifica che `COMPOSE_PROJECT_NAME` e `FRONTEND_PORT` siano impostati prima di avviare Docker.
Lo script esegue anche un controllo intelligente sulle porte: legge le etichette (`com.docker.compose.project`) dei container Docker per capire se una porta occupata appartiene allo stesso progetto (che sta per essere aggiornato) o a un altro progetto, prevenendo conflitti incrociati.
Con `--no-cache` forza la ricostruzione delle immagini partendo da zero.

## Backup dei dati (`scripts/backup.sh`)

I dati che sopravvivono ai deploy vivono in due volumi Docker: `<progetto>_uploads-data` (file caricati) e `<progetto>_db-data`. Lo script `scripts/backup.sh` ne produce archivi `.tar.gz` datati con retention automatica.

> Gli archivi contengono dati personali (account, file caricati): nascono leggibili dal solo proprietario (`umask 077`), in una cartella `0700`, e appartengono all'utente che lancia lo script (con Docker rootless lo sono già senza `chown`). Il ripristino passa da un `docker run` come quello sotto.

> Consistenza: i container restano in esecuzione, senza stop. `uploads-data` si archivia così com'è, dal volume montato in sola lettura: gli slug sono immutabili, un file caricato non viene mai riscritto (vedi backend/README.md § `FileBlobStore`). In `db-data` (il database SQLite `app.db` con la proprietà dei file caricati, più le entità che il progetto aggiunge ad `AppDbContext`) ogni database SQLite passa dall'API di backup di SQLite (`.backup`, con l'utente proprietario dei dati), che dà una copia coerente anche con scritture in corso e in modalità WAL; gli altri file del volume si copiano. `sqlite3` si scarica a ogni backup in un container `alpine` effimero. Se il progetto passa a un altro database (es. PostgreSQL) la copia coerente è il suo strumento nativo (`pg_dump`).

```bash
./scripts/backup.sh                  # backup in ./backups, tiene Backup.Retention archivi per volume (14 se non è dichiarato)
RETENTION=30 ./scripts/backup.sh     # cambia quanti archivi tenere (è un conteggio, non giorni); vince su Backup.Retention
BACKUP_DIR=/mnt/dati ./scripts/backup.sh
```

Il numero di archivi sta in `global-settings.json`, blocco `Backup` (`"Backup": { "Retention": 14 }`), ed è la stessa fonte che la Privacy Policy usa per la sezione «Copie di sicurezza». **Dichiararlo attiva il backup nel deploy**: `deploy.sh` e `deploy-release.sh` lanciano `backup.sh` (con quel numero come `RETENTION`) prima di pubblicare il backend, dopo il preflight e prima di toccare configurazione e container; un backup fallito ferma il rilascio e la produzione resta com'è (`--no-backup` pubblica comunque, con un avviso), e al primo deploy, senza ancora volumi, viene saltato. Nessun container in più. Senza il blocco il deploy non fa nessun backup e la policy non parla di backup; lanciare `backup.sh` a mano resta possibile e tiene 14 archivi. Per copie periodiche, oltre a quella di ogni rilascio, serve il cron qui sotto.

Pianificalo via cron (la cartella `backups/` è gitignorata; nel deploy bundle di una release lo script sta alla radice, `./backup.sh`):

```bash
0 3 * * * cd /percorso/progetto && ./scripts/backup.sh >> backups/backup.log 2>&1
```

Ripristino di un volume da un archivio (sovrascrive i dati; per `db-data` a backend fermo):

```bash
docker run --rm -v <progetto>_uploads-data:/data -v "$PWD/backups":/b alpine \
  sh -c 'rm -rf /data/* && tar xzf /b/uploads-data-AAAAmmGG-HHMMSS.tar.gz -C /data'
```

## Comandi utili

Il compose vuole le variabili che ricavano gli script (`FRONTEND_PORT`, `COMPOSE_PROJECT_NAME`, file effettivo): senza, ogni comando si ferma su `FRONTEND_PORT`, e un nome di progetto diverso agirebbe su container che non sono quelli del sito. Senza `BR1_SETTINGS_FILE` i container montano `.br1-settings.effective.json`, il file dell'ultimo deploy riuscito; se quel file non c'è (nessun deploy fatto da questa cartella) Docker si ferma invece di montare al suo posto una cartella vuota. Si caricano una volta nella shell, scrivendo il file effettivo in una copia di lavoro così quello in produzione non cambia. Per applicare una configurazione nuova si rilancia il deploy, non `up`.

Uno stop, un riavvio o un deploy non aspettano le schede rimaste aperte: il frontend chiude subito le connessioni ferme, dopo 5 secondi anche gli stream delle notifiche (che da soli non finiscono mai) ed esce, dentro i 10 secondi che `docker stop` concede prima di uccidere il processo. Le schede si riconnettono al container nuovo.

```bash
# Dalla root del progetto, nella stessa shell dei comandi sotto
source scripts/lib/br1-config.sh; br1_load_config ./.br1-settings.candidate.json

# Riavvia i container così come sono (stessa configurazione montata)
docker compose restart

# Ferma i servizi
docker compose down

# Ferma e rimuovi anche i volumi
docker compose down -v

# Logs frontend
docker compose logs -f frontend

# Logs backend
docker compose logs -f backend

# Shell nel frontend
docker compose exec frontend sh

# Shell nel backend
docker compose exec backend sh
```

## Dev vs Prod

| | Dev (locale, no Docker) | Prod (Docker) |
|---|---|---|
| Frontend | `npm run start` (Angular dev server) | Node SSR su `FRONTEND_PORT` |
| Backend | `dotnet run` / Visual Studio | ASP.NET Core Production su `8080` (interno o esposto) |
| Avvio | due processi separati | `./scripts/deploy.sh` (build locale) — in prod meglio `./deploy-release.sh` da release ([RELEASE.md](RELEASE.md)) |

## Nota pratica

Lo sviluppo quotidiano si fa con Visual Studio (backend) e Angular CLI (frontend); Docker non è obbligatorio. Docker resta utile per:

- pubblicazione: `scripts/deploy.sh` (build locale) o, consigliato in prod, release artifact-based ([RELEASE.md](RELEASE.md))
- test della configurazione container
- ambienti simili alla produzione (`scripts/test/public-test.sh`)
