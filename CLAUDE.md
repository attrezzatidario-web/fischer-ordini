# Fischer · ordini e consegne — guida completa per Claude

> Leggi questo documento **prima** di toccare il progetto. Contiene tutto quello che serve per continuare il lavoro senza farti rispiegare nulla.
> Aggiornato al 30/11/2026 (ultima pubblicazione: commit `f2b3047`, 40 pubblicazioni in totale).

---

## 1. Che cos'è

Gestionale web per tenere sotto controllo gli **acquisti di tasselli dal fornitore Fischer** (magazzino Fischer di Padova) destinati a **circa 10 piazzali** in Italia.

L'utente (Dario) fa solo tre cose:
1. carica le **conferme d'ordine** Fischer (PDF);
2. carica i **DDT** Fischer (PDF);
3. incolla i **link di tracciamento** del corriere (Shippeo).

Tutto il resto è automatico: lettura dei PDF, collegamenti ordine ↔ DDT ↔ tracciamento, controlli, stato delle spedizioni aggiornato ogni 30 minuti, mappa, listino prezzi con avvisi, mail ai piazzali.

- **Sito / app**: https://attrezzatidario-web.github.io/fischer-ordini/ (GitHub Pages, installabile come app)
- **Repository**: https://github.com/attrezzatidario-web/fischer-ordini (pubblico, ramo `main`)
- **Dati**: Google Foglio «Fischer ordini» + Google Apps Script (web app) + cartella Drive «Fischer PDF»
- È un **progetto separato** da «Centro di Costo» (`centrodicosto-app`): **non toccare gli altri progetti**.

---

## 2. Regole di Dario (sempre)

- Rispondi **in italiano**, frasi brevi e semplici; spiega **prima la causa** del problema, poi la soluzione.
- **Mai password in chat.** La chiave dello script (CHIAVE) sta solo nelle *Proprietà dello script*; non chiederla e non scriverla.
- **Mai prezzi d'acquisto nel repository pubblico** (né PDF reali, né dati di prova con prezzi, né il listino). I prezzi vengono solo calcolati a runtime dai dati nel Google Foglio.
- **Non deve risultare da nessuna parte dove lavora Dario** (niente nome dell'azienda, indirizzi, firma, email dei piazzali nel repository; la parola «attrezzati» va bene). Firma e indirizzi stanno solo nel Google Foglio / Drive.
- I **dati li inserisce lui**: non inventare documenti; i dati di prova servono solo per i test locali.
- Vuole un risultato **molto professionale, fluido, con belle animazioni**, ottimizzato per **telefono e tablet**.
- Pubblica tu (commit + push su `main`) e verifica; lui vede i risultati sul sito.
- Code.gs: consegnalo come file **solo se cambia**, e ricorda di ridistribuire (vedi §6).

---

## 3. Architettura

```
Browser (GitHub Pages, JS senza framework, PWA)
   │  POST text/plain {action, key, …}   (niente preflight CORS)
   ▼
Google Apps Script (web app, esegui come: me, accesso: chiunque)
   ├─ Foglio «Ordini»          una riga per conferma d'ordine (colonne leggibili + colonna «dati» = JSON completo)
   ├─ Foglio «DDT»             una riga per DDT (idem)
   ├─ Foglio «Mail piazzali»   piazzale → indirizzi email
   ├─ Foglio «Impostazioni»    oggetto/testo/cc/corpo della mail, firmaFile (id Drive), soglie (JSON prezzi)
   ├─ Drive «Fischer PDF»      PDF caricati + immagine della firma
   └─ Shippeo API pubblica     letta dallo script (UrlFetchApp) + attivatore ogni 30 minuti (everyMinutes(30); dopo il cambio va rieseguito attivaAggiornamenti)
```

- **Collegamento**: `SCRIPT_URL` è scritto in `app.js`; il codice di accesso (CHIAVE) lo inserisce l'utente una volta, oppure arriva con il **link di invito** `#accesso=CHIAVE` (frammento, rimosso subito con `history.replaceState`). Modalità **prova** = tutto in `localStorage` (`fo_docs`), senza Google.
- **Cache**: `fo_cache` (ultima copia dei documenti, apertura immediata), `fo_cfg` (collegamento), `fo_mailcfg` / `fo_soglie` (solo in modalità prova o se lo script è vecchio).
- **Aggiornamenti**: l'app controlla `index.html` (senza cache) all'apertura, al ritorno sulla scheda e ogni 15 minuti; se `app.js?v=` è cambiato si ricarica da sola (GitHub Pages tiene la pagina in cache fino a 10 minuti).

---

## 4. File del repository

| File | Cosa fa |
|---|---|
| `index.html` | struttura: barra in alto (logo animato, menu Panoramica/Ordini/DDT/Listino con bolla scorrevole, ricerca, Installa app, Incolla link, stato collegamento, Carica PDF), `main#app`. **Le versioni `?v=N` dei file si aumentano a ogni modifica.** |
| `app.js` | cuore dell'app (IIFE): Store (Google/prova), cache, lettura e collegamento documenti, controlli, tracciamento, viste (elenchi a livelli, dettagli), dialoghi, notifiche, trascina-e-rilascia, doppioni, invito, aggiornamento automatico, PWA, blocco zoom. |
| `parser.js` | lettura PDF Fischer con pdf.js (testo con posizioni): `FP.read(u8)` → `{tipo:'ordine'|'ddt', doc}`. Fatture rifiutate. |
| `pan.js` | **generato** (non modificarlo a mano): Panoramica completa. Sorgente in `strumenti/pan.src.js` + confini `strumenti/regioni.json` → `python3 strumenti/build-pan.py`. |
| `mail.js` | «Mail al piazzale»: file `.eml` per Outlook (bozza pronta: `X-Unsent: 1`), lettura firma da `.msg` Outlook (lettore CFB scritto a mano), impostazioni indirizzi/testo/firma. |
| `posta.js` | «Configuratore mail» (pulsante «Scrivi ai piazzali» nella Panoramica): modelli, piazzali (tutti / per azienda / a scelta), supervisori in copia che si spuntano da soli, Ccn, una mail per piazzale, allegati → `.eml`. Rubrica (aziende + supervisori) nel foglio «Impostazioni», riga `rubrica` (azione `salvarubrica`); classi CSS con prefisso `pq` (non `pz`: già usato). |
| `foto.js`, `foto.json` | foto ufficiali dei prodotti (media.fischer.group) nel Listino, negli ordini e nei DDT; clic = foto a tutto schermo con ingrandimento. `foto.json` si rigenera con `python3 strumenti/foto.py ../centrodicosto-app/cat-fischer.json` (solo nomi, foto e link: niente prezzi). |
| `listino.js` | «Listino»: prodotti acquistati, prezzo netto reale, variazioni, andamento, avvisi automatici e soglie per prodotto. |
| `theme.css` | tutta la grafica attuale (molti blocchi aggiunti in coda, gli ultimi vincono). `style.css` = base. |
| `sw.js` | service worker: pagina rete-poi-memoria, file `?v=` dalla memoria, mai Apps Script/Shippeo. Cache `fischer-app-v1`. |
| `manifest.webmanifest`, `icone/` | app installabile: nome «Fischer», colori `#1d1714`, icone normali + maskable + apple-touch, scorciatoie `?tab=ord|ddt|lst`. |
| `italia-hd.json` | confini ad altissima definizione, caricati solo quando si ingrandisce la mappa. |
| `logo-word.png`, `logo-badge.png` | logo Fischer diviso (scritta / riquadro col pesce) per l'animazione; `logo-fischer.png` originale; `favicon.png`. |
| `lib-pdfjs.js`, `lib-pdfjs-worker.js` | pdf.js (copiati da Centro di Costo). |
| `font-inter-*.ttf` | font Inter (precaricati). |
| `google/Code.gs` | script Google da incollare nell'editor Apps Script (vedi §6). |
| `strumenti/` | sorgente della Panoramica, confini, `confini.py` (rigenera i confini da GeoJSON ISTAT/Openpolis), `build-pan.py`, `test/` (prove Playwright). |
| `.nojekyll` | **non toglierlo** (pubblicazione veloce). `.gitignore` esclude `*.pdf`, `*.zip`. |

---

## 5. Dati e logica

### Documenti (JSON nella colonna «dati»)
- **Ordine**: `id, tipo:'ordine', num, data, stato (confermato|spedito|consegnato|annullato), dest {rs, ind, cap, citta, prov, mag}, pz (piazzale), righe[{cod, desc, ean, q, um, prezzo, per, umPrezzo, sconto (effettivo %), scontoTxt ('45 + 6%'), importo, consegna}], imponibile, scontoPct (testata), pagamento, corriere, peso, cliente, mov[] (storico), track, trk, pdf (link Drive)`.
- **DDT**: `id, tipo:'ddt', num, data, consegna (n. consegna Fischer = riferimento Shippeo), ord, ordData, colli, colliN (segnacolli), corriere, dest, righe (con colonna Qta residua), track, trk, pdf, mail (data ultima mail preparata)`.
- **trk** (tracciamento): `{ eta, etaTipo, auto {fonte:'Shippeo', carr, ref, agg}, ev[{id, src:'auto'|'man', st, d, luogo, n}] }`. Fasi: `caricato → hub → partito → consegna → consegnato` (+ `problema`, `nota`).

### Lettura PDF (parser.js)
- Piazzale dalla provincia: `RM San Cesareo, TO Torino, VE Venezia, VR Verona, MI Gorgonzola, RA Ravenna, RN Rimini, BO Bologna, PI Pisa, TE Corropoli, PE Pescara` (`PROV_PZ`); CAP con 5–6 cifre (Fischer stampa «640113»).
- Righe con **sconti a cascata** (`45 + 6%`) e descrizioni su più righe: corretto il caso San Cesareo (3 righe, non 2).
- Doppioni: impronta del documento → «identico» o «diverso» → finestra «Salta i doppioni / Aggiorna con i nuovi».

### Collegamenti e controlli (app.js)
- `ordOf(ddt)` per numero ordine; `ddtsOf(ordine)`; spedito/consegnato parziale con quantità; `late` = oltre `etaOf || prossima consegna`.
- Link Shippeo: il token è in `view.shippeo.com/road/orderPublic/{TOKEN}/…`; `orders.reference` = **n. consegna** del DDT → il link si attacca da solo al DDT giusto (`ownerOf`), altrimenti all'ordine aperto della stessa città.
- Controlli per ordine e DDT (`checksO`, `checksD`) → riquadro «Da controllare».

### Script Google (Code.gs) — azioni
`ping`, `track` (legge Shippeo per un link), `list` (**senza blocco**, per non scadere), `config`, `leggipdf` (solo PDF nella cartella «Fischer PDF»), e con blocco: `save`, `delete`, `aggiorna` (tryLock: se è già in corso un aggiornamento restituisce `occupato`), `pdf`, `salvaconfig`, `salvasoglie`, `salvarubrica`.
Funzioni da editor: `prepara` (crea fogli/cartella), `attivaAggiornamenti` (attivatore orario `aggiornaOgniOra`). Shippeo: `api.shippeo.com/core/public/orders?token=` e `…/goods/order/overview?token=` con intestazioni Origin/Referer.

---

## 6. Come si pubblica

**Sito**
1. `git pull --rebase`
2. modifica; se tocchi la Panoramica modifica `strumenti/pan.src.js` e lancia `python3 strumenti/build-pan.py`
3. aumenta `?v=N` del file cambiato in `index.html` (versioni attuali: style 7, theme 51, parser 4, pan 31, mail 7, posta 2, listino 5, foto 1, app 31); se cambia `sw.js` cambia anche `CACHE`
4. prove (vedi `strumenti/test/LEGGIMI.md`): server locale `python3 -m http.server 8766`, poi `vis.js`, `mob.js`, `perf.js`, `pwa.js`
5. commit con messaggio in italiano + `git push origin main` → GitHub Pages pubblica in ~2 minuti; l'app si aggiorna da sola.

**Script Google (solo se cambia Code.gs)**
Apri lo script (progetto Apps Script collegato al foglio «Fischer ordini») → incolla tutto `Code.gs` → Salva → **Esegui il deployment → Gestisci deployment → matita → Versione: Nuova versione → Esegui il deployment**. L'indirizzo `/exec` resta uguale. Non serve rifare `attivaAggiornamenti`.

---

## 7. Funzioni dell'app (stato attuale)

- **Panoramica**: saluto con titolo animato, riquadro impilato «Ordini aperti» (importo), 6 indicatori con grafici a colonne (8 settimane) o a segmenti; **mappa** (sagoma bianca di tutta l'Italia ad alta definizione, piazzali numerati blu con nomi, rotte curve sfumate da Padova, punto rosso «PADOVA partenza», 2D/3D, zoom vettoriale nitido con +/−/⛶, doppio clic, Ctrl+rotella, due dita; punti e nomi a misura costante); elenco piazzali numerato + prossimi arrivi; grafici (stato ordini, puntualità, andamento settimanale); Spedizioni in viaggio / Attività recenti / Da controllare con «Mostra tutti».
- **Ordini / DDT a livelli**: scegli il piazzale (schede con numeri e stato) → elenco di quel piazzale (filtri per stato) → dettaglio su pagina propria. Percorso in alto «DDT › Torino › DDT 112638». Nella pagina dell'ordine i DDT sono righe compatte.
- **Tracciamento**: pannello con fasi, eventi (automatici e manuali), corriere, consegna prevista; aggiornamento ogni 30 minuti dallo script.
- **Mail al piazzale** (pulsante nel DDT): `.eml` con destinatari del piazzale, oggetto `INVIO ORDINE FISCHER – DDT {ddt} – {piazzale}`, testo di Dario (20 pt, Calibri), link, riquadro dati, firma (immagine inline `cid:`), PDF del DDT allegato da Drive. Segnaposti: `{ddt} {data} {ordine} {piazzale} {link} {corriere} {colli} {arrivo} {dettagli}`, `**grassetto**`.
- **Listino**: prezzo netto = importo/quantità × (1 − sconto testata), mostrato per la stessa unità della conferma (es. € / 100 pz); variazioni, mini-grafici, avvisi (aumento, calo, sconto ridotto, listino cambiato, sopra la media, nuovo, soglia superata), pagina prodotto con grafico e storico acquisti, soglia «avvisami se supera». Contatore avvisi sul menu e in «Da controllare».
- **App installabile** (Android, iPhone, computer), funziona senza linea con gli ultimi dati; zoom della pagina bloccato sul telefono (resta solo sulla mappa).
- **Logo**: senza sfondo bianco; pesce che entra nuotando, scritta che si svela, riflesso ogni 9 s, pesce che nuota al passaggio del mouse.

---

## 8. Scelte di grafica e fluidità (da rispettare)

- Tema: barra alta scura calda, contenuti su schede chiare, accento verde acqua `#14917f`, rosso Fischer `#e2231a`, blu mappa `#2f5aa8`; font Inter.
- Animazioni **solo con transform/opacity**; niente `filter: blur` nelle animazioni; niente `backdrop-filter` (senza foto di sfondo non serve e rallenta); animazioni continue in pausa quando non si vedono.
- **Niente View Transitions del browser** (lampo nero su alcuni PC Windows): il cambio pagina usa la classe `.pg-in` (dissolvenza + scorrimento con direzione).
- **Niente `content-visibility` e niente scorrimento interno nei riquadri della Panoramica** (su Chrome per Windows il testo a volte non veniva disegnato).
- Mappa: livello fermo (sagoma, ombra a strati senza filtri, disegnata con margine 3×) + livello animato; zoom = trasformazione durante il movimento, ridisegno vettoriale a fine movimento.
- Dario ha bocciato: mappa scura «torre di controllo», mappa 3D con colonne, mappa stradale (MapLibre/OpenFreeMap). Gli piace lo stile della sua foto di riferimento: sagoma bianca, punti blu numerati, linee curve da un punto di partenza, comandi 2D/3D e + − ⛶ in alto a destra.

---

## 9. Cose in sospeso

1. **Ridistribuire Code.gs** (nuova versione) se Dario non l'ha ancora fatto: serve per lettura elenco senza blocco, mail ai piazzali (indirizzi/firma/PDF allegato) e soglie del listino.
2. Prima volta mail: aprire un DDT → «✉ Mail al piazzale» → «Indirizzi e firma» → trascinare `indirizzi-piazzali.json` (nel pacchetto, cartella `privato/`) e la mail di esempio `INVIO_ORDINE_FISCHER.msg` → Salva.
3. Domanda aperta: mettere in **Cc** fissi alcuni responsabili (area manager, controller…)? Il campo esiste già.
4. Ricaricare il PDF di **San Cesareo** scegliendo «Aggiorna con i nuovi» (prima leggeva 2 righe su 3).
5. Offerte fatte e non richieste: correggere lo stesso errore degli sconti a cascata in `fischer.js` di Centro di Costo; link di invito «solo lettura».
6. San Cesareo non ha indirizzi email (non è tra i 10 piazzali dell'Excel).

---

## 10. Cronologia in breve

Nuovo progetto separato → lettura PDF e collegamenti → Google Foglio + Drive → tracciamento automatico Shippeo ogni ora → grafica (pacchetto «Glassy Dashboard 42», poi a tutto schermo senza foto) → logo → mappa (5 versioni, ora come la foto di riferimento, alta definizione e zoom nitido) → link di invito senza password → trascina-e-rilascia → avviso doppioni → telefono/tablet → fluidità (misure prima/dopo) → caricamento affidabile (tentativi, copia locale, niente documenti persi) → grafici delle schede → mail ai piazzali → aggiornamento automatico delle versioni → niente lampo nero → filtri azzerati dal menu → navigazione a livelli → listino con avvisi → app installabile → niente zoom sul telefono.
