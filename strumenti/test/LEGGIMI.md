# Prove automatiche (Playwright)

Servono a controllare il sito prima di ogni pubblicazione. Non contengono documenti reali.

1. Avvia un server locale dalla cartella del repository: `python3 -m http.server 8766`
2. Metti nella cartella `prove/` (fuori dal repository, non va pubblicata) i PDF di prova:
   `prove/pdf/conferma.pdf` (conferma d'ordine), `prove/pdf/ddt.pdf` (DDT), `prove/sc/sc.pdf` (conferma con sconti a cascata).
   Sono conferme/DDT Fischer reali: **non caricarli mai su GitHub** (contengono prezzi d'acquisto).
3. Esegui per esempio `node strumenti/test/vis.js` (mappa e clic), `node strumenti/test/mob.js` (telefono e tablet, controlla che nulla esca dai bordi),
   `node strumenti/test/perf.js PRIMA` (fotogrammi persi: apertura, scorrimento, cambio pagina), `node strumenti/test/pwa.js` (app installabile e senza linea).

`perf.js` contiene anche la funzione SEED che crea ordini di prova per 6 piazzali partendo dai PDF caricati.
