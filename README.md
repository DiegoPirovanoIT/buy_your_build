# Buy Your Build

_Un gioco di Diego Pirovano._

Gioco web per 2 giocatori sullo stesso dispositivo: scegli uno scenario (un bunker, una pizza, una vacanza…), compra all'asta gli oggetti migliori con un budget limitato (o paga per rifilare quelli peggiori all'avversario) e scopri chi ha costruito la build migliore.

**Gioca subito: https://diegopirovanoit.github.io/buy_your_build/**

## Le regole in breve

- Ogni **round** ha uno scenario con **10 oggetti**, messi all'asta uno alla volta in ordine casuale. Ogni giocatore parte con lo stesso budget (default 20 €), che si resetta a ogni round. I punteggi degli oggetti sono nascosti fino alla fine.
- **Chi apre**: il Giocatore 1 nei round dispari, il Giocatore 2 in quelli pari; dentro il round si alterna oggetto per oggetto.
- **L'offerta** ha una direzione e un importo:
  - "Lo prendo" (da 0 € in su): paghi e l'oggetto è tuo. A 0 € lo tieni gratis.
  - "Lo do all'altro" (da 1 € in su): paghi per rifilare l'oggetto all'avversario, utile per le trappole.
- L'altro giocatore può **accettare** oppure **controbattere** con un'offerta che ribalta il risultato e vale almeno 1 € in più. Se non ha soldi per controbattere accetta in automatico. **Paga solo chi ha fatto l'ultima offerta.**
- A fine asta decide il **giudice**, a scelta nelle impostazioni:
  - **automatico**: somma dei punteggi degli oggetti più le **combo** (sinergie, doppioni, scontri) i cui oggetti sono tutti dello stesso giocatore; a parità vince chi ha più soldi avanzati;
  - **umano**: una terza persona sceglie tra due build, anche anonime ("Mescola i lati").
- Vince la partita chi vince più round (default 3). Alla fine il pulsante "Come sono stati calcolati i punteggi" spiega oggetti, combo e motivi.

Impostazioni (budget 5–200 €, round, giudice, nomi, scenari, audio) si salvano nel browser.

## Per sviluppare

```bash
npm test                              # test del motore (node:test)
npm run validate                      # valida tutti gli scenari
npm run validate -- --check-images    # verifica anche le immagini
npm run serve                         # http://localhost:8080
```

Vanilla JS con ES modules, nessuna build e nessuna dipendenza a runtime. Sito statico su GitHub Pages.

## Documentazione

- Regole e design: [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md)
- Architettura: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Piano di lavoro: [docs/ROADMAP.md](docs/ROADMAP.md) · Avanzamento: [docs/PROGRESS.md](docs/PROGRESS.md)
- Crediti audio e immagini: [CREDITS.md](CREDITS.md)
