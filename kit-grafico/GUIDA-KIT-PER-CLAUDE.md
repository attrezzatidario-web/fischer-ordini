# Kit grafico «gestionale» — guida per Claude

> Questo kit porta su **qualsiasi altro progetto** (gestionale, app, sito interno) lo stesso stile, le stesse animazioni e la stessa fluidità del progetto «Fischer · ordini e consegne».
> Leggilo tutto prima di iniziare. Lavora **in italiano**, frasi brevi, spiegando prima la causa e poi la soluzione.

## 1. Cosa c'è nella cartella

| File | A cosa serve |
|---|---|
| `kit.css` | **tutto lo stile**: valori di base (colori, forme, ombre, curve di movimento), struttura con testata scura che sfuma nel chiaro, menu a pillola con bolla, strumenti, pulsanti, etichette, campi, intestazioni con parole animate, percorso, schede, indicatori con mini-grafici, riquadri di scelta, righe, avvisi, tabelle che diventano schede, finestre, notifiche, attesa, scheletri, trascina-qui, animazioni, telefono/tablet, app installata, «riduci movimento». |
| `kit.js` | **movimento e comportamenti** in `window.KIT`: `words`, `count`, `reveal`, `navSync`, `page`, `spotlight`, `bars`, `segs`, `barCaptions`, `labels`, `toast`, `busy`, `dialog`, `dropFiles`, `pauseOffscreen`, `autoUpdate`, `noZoom`, `pwa`, più `esc`, `num`, `eur`. |
| `demo.html` | **pagina modello**: un piccolo gestionale finto che usa solo il kit (Panoramica, Elenco, Tabella). Aprila per vedere lo stile; copiane la struttura. |
| `font/` | font Inter (regular, semibold, bold). |
| `pwa/` | modello di `manifest.webmanifest`, `sw.js` (service worker), `icone.py` (crea le icone dell'app da un logo PNG). |
| `test/controllo.js` | prova automatica: 6 schermi da 360 a 1440 px, elementi fuori dai bordi, errori JavaScript, fotogrammi persi scorrendo. |
| `extra/` | **parte 2** (componenti aggiunti dopo): `extra.css` (da caricare dopo `kit.css`), `kit-extra.js` (`window.KITX`), `vetrina.html` (tutti i componenti in una pagina). Vedi §9–§11. |

## 2. Procedura per applicare il kit a un altro progetto

1. **Capisci il progetto**: quali pagine/sezioni ci sono, che dati mostra, se ha già un framework (React, Vue…) o è HTML/JS semplice. **Non toccare la logica dei dati**: cambi solo l'aspetto e il movimento.
2. **Copia nel progetto** `kit.css`, `kit.js`, `font/` (e `pwa/` se deve diventare un'app). Collega i file con versione: `kit.css?v=1`, `kit.js?v=1` (aumenta il numero a ogni modifica).
3. **Personalizza i valori di base** in cima a `kit.css` (sezione 1): `--accent` (colore principale), `--brand` (colore del marchio), i colori della testata `--head-1…4` se servono, il nome nel marchio. Non cambiare le curve di movimento.
4. **Ricostruisci la struttura** come in `demo.html`:
   ```html
   <div class="window">
     <header class="topbar">  <a class="brand">logo + nome</a>
       <nav class="nav"> <button class="nav-tab on" style="--i:0">…</button> … </nav>
       <div class="tools"> <label class="gsearch">…</label> <button class="tool" id="inst" hidden>…</button> <button class="btn primary">…</button> </div>
     </header>
     <main class="main" id="app"></main>
   </div>
   ```
5. **Mappa i componenti esistenti** sui componenti del kit (vedi §3). Ogni pagina inizia con `.phead` (occhiello, titolo con `KIT.words(...)`, sottotitolo). Le sezioni che devono comparire scorrendo hanno la classe `rv`.
6. **Collega il movimento** dopo ogni disegno di pagina:
   ```js
   KIT.page(main, chiavePagina, html, indietro);   // cambio pagina con direzione e posizione ricordata
   KIT.reveal(main); KIT.barCaptions(main);         // sezioni .rv che compaiono + contatori + didascalie dei grafici
   // una volta all'avvio:
   KIT.spotlight(); KIT.noZoom(); KIT.pwa({ name: 'Nome app' }); KIT.autoUpdate('app.js'); requestAnimationFrame(() => KIT.navSync());
   ```
   Numeri che contano: `<b data-count="7">7</b>`, importi: `<b data-eur="26756.47"></b>`.
7. **App installabile** (se richiesto): `python3 pwa/icone.py logo.png` → cartella `icone/`; copia `pwa/manifest.webmanifest` (cambia nome, colori, scorciatoie) e `pwa/sw.js` (cambia `CACHE`); nella testa della pagina:
   ```html
   <link rel="manifest" href="manifest.webmanifest"> <meta name="theme-color" content="#1d1714">
   <meta name="apple-mobile-web-app-capable" content="yes"> <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
   <link rel="apple-touch-icon" href="icone/apple-touch-icon.png">
   <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
   ```
8. **Prova** con `node test/controllo.js http://localhost:PORTA/pagina.html` (deve dire «Tutto a posto su tutti gli schermi»), guarda le schermate a 390 px e 1440 px, poi pubblica.

## 3. Componenti (nome → uso)

- **Testata**: `.window` (sfondo scuro caldo che sfuma nel chiaro, con luci verde acqua e arancio), `.topbar`, `.brand` + `.brand-t`.
- **Menu**: `.nav` › `.nav-tab` (con `--i` per l'entrata a cascata) + `.nav-bubble` creata da `KIT.navSync()`; contatore rosso `.nav-badge` (con `hidden` quando è 0). Sotto i 980 px il menu diventa una **barra fluttuante in basso**.
- **Strumenti**: `.gsearch` (ricerca a pillola), `.tool` (pulsante tondo di vetro), `.btn.primary` (nero), `.btn.white` (grande bianco), `.btn.sm`, `.btn.danger`.
- **Etichette**: `.chip` (+ `.ok`, `.warn`, `.bad`, `.blue`), filtri `.chip-f` (+ `.on`).
- **Intestazione**: `.phead` › `.eyebrow`, `h1` (con `KIT.words`), `.psub`. **Percorso**: `.crumbs` (pulsanti per i livelli precedenti, `<b>` per quello attuale).
- **Schede**: `.card` › `.card-h` (`h3` + nota a destra); griglie `.grid2/.grid3/.grid4`.
- **Indicatori**: `.kps` › `.kp` (+ `.bad/.warn/.good`) con `small` (titolo), `b` (numero), `.kp-s` (sottotitolo) e un mini-grafico: `KIT.bars([valori 8 settimane], i => etichetta, ['ordine','ordini'])` oppure `KIT.segs(n, totale, 'aperti')`.
- **Riquadri di scelta** (primo livello di una sezione): `.tiles` › `.tile` (+ `.go/.open/.bad/.ok/.info`) con `.tile-h` (pallino + nome), `.tile-n` (numero grande), `.tile-s`, `.tile-go` (freccia).
- **Elenchi**: `.rows` › `.row` (con `--n` per la cascata). **Avvisi**: `.alerts` › `.alert` (+ livello). **Filtro attivo**: `.fbar` con «Mostra tutti».
- **Schede lunghe**: niente scorrimento interno; voci in più con classe `xtra` e pulsante `.cmore[data-cmore]` («Mostra tutti / Mostra meno»).
- **Tabelle**: `.tbl-wrap` › `table.tbl` (colonne di testo con `.l`); sotto i 900 px diventano schede (le etichette le mette `KIT.labels`).
- **Finestre**: `KIT.dialog(html)` (sul telefono si apre dal basso), **notifiche** `KIT.toast(testo, errore)`, **attesa** `KIT.busy('Testo…')` / `KIT.busy()`, **scheletri** `.sk`, **trascina-qui** `KIT.dropFiles(fn, 'testo')`.

## 4. Movimento (coreografia)

- **Apertura**: la barra del menu scende (`barIn`), le voci salgono a cascata (70 ms), gli strumenti «spuntano» (`popIn`), il titolo sale parola per parola (90 ms).
- **Scorrendo**: ogni sezione `.rv` entra con `secIn` (sale di 22 px e si schiarisce, 0,8 s, a cascata di 75 ms); i numeri contano fino al valore (1,3 s, curva expo); le colonne dei mini-grafici crescono una dopo l'altra; i segmenti si accendono in sequenza; le linee SVG con `class="draw"` e `pathLength="1"` si disegnano.
- **Cambio pagina**: la nuova pagina entra con dissolvenza + 26 px di scorrimento **da destra andando avanti, da sinistra tornando indietro**; tornando indietro si ritrova il punto dell'elenco.
- **Interazione**: pulsanti che si «schiacciano» al tocco (scala 0,96), schede che si alzano al passaggio del mouse con rimbalzo (`--spring`), **luce che segue il puntatore** su `.kp` e `.tile`, didascalia delle colonne al passaggio, bolla del menu che scorre con rimbalzo.
- **Curve**: `--e-out` (entrate), `--e-io` (disegni), `--spring` (rimbalzi), `--ease` (generale). Durate: 0,2 s (piccole cose), 0,45 s (pagine, righe), 0,8–1,3 s (sezioni, numeri, grafici).

## 5. Regole di fluidità (obbligatorie: sono la causa dei «micro-scatti» già risolti)

1. Anima **solo `transform` e `opacity`**. Mai `filter: blur()`, `box-shadow`, `width/height/top/left` in animazione.
2. **Niente `backdrop-filter`** (vetro sfocato): costa a ogni fotogramma. Il vetro si imita con sfumature semitrasparenti.
3. **Niente View Transitions del browser** (`document.startViewTransition`): su alcuni PC Windows fanno un **lampo nero**. Usa `KIT.page`.
4. **Niente `content-visibility`** e **niente scorrimento interno** nelle schede: su Chrome per Windows il testo a volte non viene disegnato. Usa `xtra` + «Mostra tutti».
5. Le animazioni continue (pulsazioni, luci) vanno **in pausa quando non si vedono**: `KIT.pauseOffscreen(elemento)`.
6. Le pulsazioni si fanno con un anello `::after` che scala (`.pulse`), non con un'ombra che cambia.
7. Disegni pesanti (mappe, grafici grandi): livello **fermo** separato da quello **animato**; niente filtri SVG sul livello animato.
8. Ridisegni solo se i dati sono cambiati (confronta l'HTML nuovo con quello attuale prima di sostituirlo).
9. Misura prima e dopo: `test/controllo.js` (fotogrammi persi) e, per pagine pesanti, una prova con CPU rallentata ×4.

## 6. Telefono e tablet

- Punti di rottura: **1250** (ricerca più corta, sparisce il sottotitolo del marchio), **980** (menu in basso fluttuante, spazio in fondo alla pagina, campi a 16 px), **900** (tabelle a schede), **560** (telefono: testata su due righe, una colonna, finestre dal basso), **400** (menu compatto).
- Nelle griglie i figli hanno `min-width: 0` (altrimenti la pagina diventa più larga dello schermo).
- Niente zoom della pagina sul telefono (`KIT.noZoom()`; le zone dove serve, es. una mappa, hanno `data-zoom`).
- Spazi sicuri per notch e barra di stato: `env(safe-area-inset-*)`; in app installata la classe `html.pwa`.

## 7. Logo animato (come nel progetto Fischer)

- Logo PNG **trasparente**, niente riquadro bianco dietro. Se ha due parti (scritta + simbolo) dividile in due PNG.
- Entrata: il simbolo arriva «nuotando» (traslazione con piccoli ondeggiamenti, 1,15 s), poi la scritta si svela da sinistra (`clip-path: inset(0 100% 0 0)` → `inset(0)`, 0,95 s).
- Riflesso: un elemento con `mask: url(logo.png)` contiene una striscia bianca inclinata che attraversa le lettere ogni 9 s; al passaggio del mouse il riflesso parte subito e il simbolo ondeggia.
- Alone del colore del marchio molto leggero (opacità ~0,1) dietro la scritta, per staccarla dalla testata scura.

## 8. Cose che l'utente ha chiesto e apprezza

Grafica **molto professionale**, ordinata e pulita; **animazioni belle ma fluidissime**; tutto **perfetto su telefono e tablet**; app **installabile** con logo; **niente zoom** sul telefono; **niente lampi o scatti**; navigazione **a livelli** (scegli il gruppo → elenco → dettaglio su pagina propria, con percorso in alto); dati privati (prezzi, indirizzi, firme) **mai** nei repository pubblici.


## 9. Componenti aggiunti dopo (cartella `extra/`)

Carica **dopo** il kit: `<link rel="stylesheet" href="extra/extra.css?v=1">` e `<script src="extra/kit-extra.js?v=1"></script>`. Esempio vivo di ognuno in `extra/vetrina.html`. Nel progetto completo (cartella `progetto-fischer/` del pacchetto) trovi l'uso reale indicato a destra.

| Componente | Classi / funzione | Uso reale nel progetto Fischer |
|---|---|---|
| Mini-grafico con andamento (linea morbida che si disegna, sfumatura, punto finale con onda; rosso = sale, verde = scende, grigio-blu = stabile; scala minima ±4% così pochi centesimi non diventano una montagna) | `.lsp` · `KITX.spark(valori)` + **una volta** `KITX.sparkDefs()` · la riga deve stare in `table.lt tbody tr` (con `--n` per l'ordine di entrata) | `listino.js` → `spark`, `smooth` |
| Curva morbida per qualsiasi grafico (monotona: non crea picchi finti) | `KITX.smooth(punti)` | grafico grande del prodotto in `listino.js` |
| Miniatura prodotto (sfondo bianco, scheletro che luccica, dissolvenza all'arrivo) | `.pf` (`.pf.z` = si ingrandisce), dentro `.pdc` accanto al testo | `foto.js` (riempie i segnaposto `data-pf` da solo con un MutationObserver) |
| Riquadro grande del prodotto | `.pfh`, `.pfh-img`, `.pfh-tx` | `foto.js` → `hero` |
| Foto a tutto schermo (clic = ingrandisci nel punto, il mouse sposta, Esc chiude) | `.pfx` · `KITX.lightbox(src, {title, cat, sub, link})` | `foto.js` → `open` |
| Avviso rosso con elenco delle differenze (pallino che pulsa 3 volte) | `.cmp-alert`, `.cmp-ic`, righe tabella `.cmp-bad` | `app.js` → `cmpAlert`, `cmpCard` |
| Finestra grande a passaggi (testata scura con bagliore, busta animata, schede con bolla) | `.pq-dlg > .pqc`, `.pqc-h`, `.pqc-glow`, `.pqc-ic`, `.pqc-tabs` · `KITX.slider(nav)` | `posta.js` (configuratore mail) |
| Passaggi con spunta che si disegna e linea di avanzamento | `.pqr`, `.pqr-i(.done/.on)`, `.pqr-fill` · `KITX.stepper(rail, sezioni, contenitore)` | `posta.js` → `spy` |
| Riquadro di sezione con icona | `.pqs`, `.pqs-ic`, `.pqs-n` (contatore), `.pqs-hint` | `posta.js` |
| Schede di scelta (modelli) e caselle (elementi) | `.pqm > .pqm-i`, `.pqp > .pqp-i` con `.pq-ck` | `posta.js` |
| Etichette cliccabili / filtri rapidi | `.pq-chip(.on)` dentro `.pqq` | `posta.js` |
| Interruttori | `.pq-tg` (input + span + b + small) dentro `.pqo` | `posta.js` |
| Zona allegati (graffetta che si inclina, verde quando trascini) + file con icona per tipo | `.pqf-z`, `.pqf-l`, `.pqf-f`, `.pqf-x.pdf/.xls/.doc/.img` · `KITX.dropzone(zona, onFiles)` | `posta.js` |
| Riepilogo con cerchietti e numeri che scorrono | `.pqc-sum`, `.pqc-av`, `.pqc-k` · `KITX.avatars`, `KITX.tween` | `posta.js` |
| Pulsante principale con stati (rotellina → verde con spunta) e scorciatoia | `.pqc-go` (+ `.pqc-go-i`, `.pqc-go-t`, `.pqc-go-k`) · `KITX.btnState(btn, 'busy'/'done'/'')` | `posta.js` → `scarica` |
| Anteprima dal vivo computer/telefono | `.pqc-fr` (+ `.tel`), `.pqc-dev` | `posta.js` |
| Telefono: barra fissa in basso + foglio che sale | `.pqbar`, `.pq-dlg.sheet .pqc-prev` | `posta.js` |

Impaginazione della finestra a passaggi: **3 colonne solo da 1500 px** in su; sotto, passaggi in alto sopra il modulo e anteprima a destra a tutta altezza; sotto 900 px una colonna; sotto 640 px barra fissa e foglio. Su schermi bassi (≤ 820 px) riepilogo compatto, il pulsante resta sempre visibile.

## 10. Mail professionali (file .eml per Outlook)

Riferimento: `progetto-fischer/mail.js` (`bodyHtml`, `eml`, `artFasi`, `artBtn`, `artFoto`) e `posta.js` (`html`).
- Il file `.eml` con `X-Unsent: 1` si apre in Outlook come **bozza pronta**. Struttura `multipart/mixed` → `multipart/related` (HTML + immagini incorporate `cid:`) + allegati.
- **Impaginazione solo a tabelle con stili in linea** (larghezza 640 px, `@media` solo come aiuto per i telefoni). Outlook per Windows **ignora** angoli arrotondati, cerchi, margini negativi e blocca le immagini esterne.
- Per questo: logo, firma, **fasi della spedizione e pulsante** sono **immagini disegnate con `<canvas>` e incorporate** (`cid:`) — si vedono identiche ovunque. Le foto dei prodotti vengono scaricate (CORS) e incorporate anche loro.
- **Niente forme VML** (in bozza Outlook le seleziona e il link si perde). Il pulsante è `<a href><img></a>`.
- In una **bozza** Outlook i link si aprono solo con **Ctrl + clic** (chi riceve la mail clicca normalmente): dirlo all'utente.
- «Mail vuota» = **solo bianco + firma**, niente intestazioni.
- Firma: letta dal `.msg` di esempio dell'utente (lettore CFB in `mail.js`), salvata solo nei dati privati (mai nel repository).

## 11. Lezioni imparate (evitano errori già fatti)

1. **Nomi di classe unici per ogni nuovo modulo** (es. prefisso `pq`): `.ck`, `.pzs`, `.tg` esistevano già e rompevano l'impaginazione.
2. Le finestre sopra l'app fanno `stopPropagation` di `click/change/input/drop`: l'app usa attributi `data-*` con gli stessi nomi (`data-pz`, `data-go`, `data-tab`) e reagiva ai clic dentro la finestra.
3. **Elementi `position: fixed`** (barra in basso, foglio) non funzionano se un antenato ha `transform` o un'animazione di `transform` attiva: sul telefono le entrate usano solo `opacity`.
4. Un contenitore che deve scorrere dentro una griglia `auto 1fr` vuole `min-height: 0`.
5. Tre colonne affiancate su un portatile (≈1300 px) sono **troppo strette**: passaggi in alto e due colonne.
6. Le prove si fanno sempre a 360, 390, 820, 1024, 1324, 1366, 1440 e 1920 px, controllando sbordature ed errori.
7. Rispondere **sempre in italiano**.
