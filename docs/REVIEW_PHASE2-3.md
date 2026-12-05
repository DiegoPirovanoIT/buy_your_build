# Revisione delle Fasi 2–3 (parziale, interrotta il 2026-11-15)

Fatta dall'agente `code-reviewer`. **Parziale**: le regole viste dal giocatore sono state controllate a fondo nel browser; robustezza, layout, accessibilità e sito pubblicato NON sono stati provati nel browser (solo lettura del codice).

## Verificato nel browser (6 partite complete, 13 round, 375×760)
Confronto a ogni turno con un modello indipendente delle regole di GAME_DESIGN §4: nessuna discrepanza, nessun errore in console. Offerte permesse/vietate, frasi sull'offerta, apritore, soldi, miniature, punteggi nascosti durante l'asta, anonimato di "mescola i lati", risultati e dettaglio punteggi contro i JSON, payload degli eventi: tutto corretto.

## Da correggere

### Importanti
1. **Doppio tap su "Conferma" nel giudizio** (sospetto, non provato) — `js/ui/judge.js:111-112`. "Vedi il risultato" compare quasi nello stesso punto e manca il blocco anti doppio tap che c'è nell'asta: il secondo tap può saltare la rivelazione. Correzione: ignorare i tap per ~300 ms dopo la conferma, come in `auction.js`.
2. **`round:end.tieBreak` sbagliato col giudice umano** (verificato nel codice) — `js/ui/roundResult.js:249`. Invia il criterio di spareggio automatico anche quando ha deciso il giudice (si può avere `tieBreak: "draw"` con `winner: "p1"`). L'audio potrebbe suonare il pareggio con un vincitore. Correzione: `tieBreak: human ? null : verdict.breakdown.tieBreak`, e documentarlo in ARCHITECTURE §6.
3. **Tasto indietro del browser** (sospetto) — esce dal sito e la partita va persa: nessuna voce nella history, nessun `beforeunload`. Correzione: `pushState` + `popstate` che apre la conferma di abbandono, e/o partita salvata in `sessionStorage`.
4. **Il modale non intrappola né ripristina il focus** (verificato nel codice) — `js/ui/components.js:235-253`. Correzione: salvare e ripristinare l'elemento attivo, ciclo del Tab dentro il modale (o `<dialog>` con `showModal()`).

### Minori
5. `js/router.js:4`: importa `el` da `ui/components.js`, non previsto da ARCHITECTURE §3. Usare `document.createElement`.
6. Flag `alive` a livello di modulo in intro, auction, judge, roundResult, final: un caricamento di un montaggio precedente può agire su un nodo staccato e duplicare `round:start` / `item:reveal` (raro). Usare un contatore per montaggio.
7. `js/ui/final.js:94`: l'array di pulizia cresce a ogni apertura del dettaglio (innocuo).
8. `js/events.js`: il try/catch non cattura gli errori degli handler `async`. Documentare o usare `Promise.resolve(ret).catch(...)`.
9. `js/ui/final.js:101`: la rivincita prende le impostazioni dalla partita precedente e gli scenari dalle impostazioni attuali. Usare una sola fonte.
10. Se `index.json` non si carica non si può salvare nessuna impostazione, nemmeno i nomi.
11. Eventi per grafica e audio: mancano un evento di cambio turno, un evento prima del verdetto (rullo di tamburi) e l'indicazione "trappola regalata" in `item:assigned` (oggi si ricava da `owner !== payer`).

## Non controllato (da riprendere prima del rilascio, T10)
- Nel browser: ricarica a metà partita, tasto indietro, doppi/tripli tap fuori dall'asta, impostazioni corrotte, localStorage non disponibile, scenario 404 / JSON non valido / rete assente, cambio di impostazioni prima della rivincita.
- Nomi con caratteri HTML (nel codice non c'è `innerHTML`, quindi improbabile).
- Layout a 360×640 e 1280×800, build piena contro vuota, zoom.
- Accessibilità nel browser (tastiera, contrasto).
- Memory leak con montaggi ripetuti.
- Partita completa sul sito pubblicato.

Script del revisore: `/tmp/byb-pw/review/lib.mjs`, `rules.mjs` (cartella temporanea, può sparire).
