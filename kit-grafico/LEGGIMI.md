# Kit grafico «gestionale»

Questa cartella contiene **tutta la grafica** del progetto Fischer (colori, componenti, animazioni, fluidità, versione telefono/tablet, app installabile) in una forma **riutilizzabile per qualsiasi altro progetto**.

## Come usarlo con Claude
1. Apri la chat del progetto che vuoi trasformare.
2. Allega questa cartella (lo zip) oppure indica il link: https://github.com/attrezzatidario-web/fischer-ordini/tree/main/kit-grafico
3. Scrivi: **«Applica il kit grafico a questo progetto seguendo GUIDA-KIT-PER-CLAUDE.md»**.
   Claude rifà l'aspetto e il movimento senza toccare la logica e i dati, poi lo prova su telefono, tablet e computer.

## Per vederlo
Apri `demo.html` (meglio da un piccolo server locale, oppure dal link GitHub Pages:
https://attrezzatidario-web.github.io/fischer-ordini/kit-grafico/demo.html,
e i componenti nuovi: https://attrezzatidario-web.github.io/fischer-ordini/kit-grafico/extra/vetrina.html).

## Contenuto
- `GUIDA-KIT-PER-CLAUDE.md` — istruzioni complete per Claude
- `kit.css` — lo stile · `kit.js` — animazioni e comportamenti · `demo.html` — esempio
- `extra/` — componenti aggiunti dopo (mini-grafici, foto a tutto schermo, avvisi, finestra a passaggi, interruttori, allegati, pulsante con stati); vetrina: `extra/vetrina.html`
- `font/` — Inter · `pwa/` — app installabile (manifest, service worker, generatore di icone) · `test/controllo.js` — prova automatica
