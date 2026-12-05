# Registro delle decisioni

> Decisioni di design prese con l'utente. Le più recenti in fondo. Le regole complete stanno in GAME_DESIGN.md.

| # | Data | Decisione | Motivo / note |
|---|---|---|---|
| D1 | 2026-11-15 | Si gioca sullo **stesso dispositivo** (hot-seat). Online forse in futuro. | Più semplice; l'online richiederebbe un backend (Cloudflare Workers, gratis) |
| D2 | 2026-11-15 | Costo **€0**: GitHub Pages, nessun servizio a pagamento | Vincolo dell'utente |
| D3 | 2026-11-15 | ~~Il primo oggetto della partita lo apre un giocatore a caso, poi si alterna tra round~~ Sostituita da D16 | Richiesta dell'utente |
| D4 | 2026-11-15 | Offerta = direzione ("Lo prendo" / "Lo do all'altro") + importo da 0 a tutti i soldi | Si può pagare per rifilare all'avversario un oggetto che peggiora la build |
| D5 | 2026-11-15 | **0 € = "lo tengo gratis"**. "Lo do all'altro" costa almeno 1 € | Chiarito dall'utente |
| D6 | 2026-11-15 | Una controfferta deve **ribaltare chi riceve l'oggetto** e costare almeno corrente + 1 €. Se l'apritore offre 0 €, l'altro può solo lasciarglielo o prenderlo da 1 € in su | Chiarito dall'utente |
| D7 | 2026-11-15 | Paga solo chi ha fatto l'ultima offerta | Conseguenza di D4–D6 |
| D8 | 2026-11-15 | Nessuna regola speciale per chi resta a 0 €: può solo aprire a 0 € o accettare | Emerge da D5/D6; sostituisce la regola iniziale "l'altro decide gratis" |
| D9 | 2026-11-15 | Più round: **scenario diverso per round**, budget che si resetta, vince chi vince più round; i soldi avanzati servono solo come spareggio | Confermato dall'utente |
| D10 | 2026-11-15 | Punteggi di oggetti e combo **nascosti durante l'asta** | Altrimenti l'asta sarebbe banale |
| D11 | 2026-11-15 | Combo da 2 o 3 oggetti, da −10 a +10; i "doppioni" sono combo negative; ogni combo ha una **descrizione obbligatoria** del perché | Richiesta dell'utente |
| D12 | 2026-11-15 | Giudice umano: opzione "mescola i lati" (Build A/B anonime); dopo il verdetto si può vedere anche il punteggio automatico | Confermato dall'utente |
| D13 | 2026-11-15 | Primi 3 scenari: **Bunker nucleare, Pizza perfetta, Vacanza dei sogni**; obiettivo ≥ 50 | Scelta dell'utente |
| D14 | 2026-11-15 | Immagini da **Wikimedia Commons**, con un'emoji come fallback | Link stabili, licenza libera, nessun blocco agli hotlink |
| D15 | 2026-11-15 | Fasi dedicate a **grafica/animazioni** e **audio** (effetti con la Web Audio API) | Richiesta dell'utente |
| D17 | 2026-12-05 | Nell'asta niente slider: − e + (passi da 1 €, ripetuti e accelerati se tenuti premuti) con il numero al centro, **modificabile con la tastiera** (importo senza segno; direzione data da etichetta/colore; il valore scritto è portato al valore legale più vicino alla conferma). Il pulsante "Accetta" diventa **"Lascia"** e va a sinistra; "Offri" a destra. La regola (accettare l'ultima offerta) non cambia | Chiesto dall'utente |
| D16 | 2026-12-05 | Il primo apritore di ogni round alterna: round 1 → Giocatore 1, round 2 → Giocatore 2, e così via; dentro il round si alterna oggetto per oggetto; la rivincita riparte da G1. Niente sorteggio | Chiesto dall'utente: con 10 oggetti per round il primo oggetto lo apriva sempre lo stesso giocatore |
| D18 | 2026-12-05 | Ridisegno grafico: resta il game show, ma con palette limitata (panno verde, avorio, ottone, vermiglio/azzurro), font self-hosted (Alfa Slab One + Atkinson Hyperlegible), icone Lucide al posto di tutte le emoji dell'interfaccia, forme nette e ombre piene al posto di gradienti e aloni. Le emoji dei dati degli scenari non cambiano formato e non sono più disegnate | Chiesto dall'utente: "sembra troppo fatto da IA"; direzione scelta: "mantieni questo stile di game show ma miglioralo" |
