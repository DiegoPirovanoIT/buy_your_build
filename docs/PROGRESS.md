# Avanzamento

> Aggiornare a fine di ogni sessione o task. Stati possibili: ⬜ da fare · 🟡 in corso · ✅ fatto · ⛔ bloccato.

## Stato dei task

| Task | Descrizione | Stato | Branch | Note |
|---|---|---|---|---|
| — | Design del gioco e documentazione | ✅ | main | GAME_DESIGN, ARCHITECTURE, ROADMAP, CLAUDE.md |
| T0 | Scaffold, CI, Pages | ✅ | task/T0-scaffold | Struttura creata; repo GitHub e Pages ancora da attivare (vedi note) |
| T1 | Motore d'asta | ✅  | task/T1-T2-engine | unito a main |
| T2 | Punteggio + orchestrazione partita | ✅  | task/T1-T2-engine | unito a main |
| T3a | Validatore degli scenari | ✅  | task/T3a-validator | unito a main |
| T3b | 3 scenari (Bunker, Pizza, Vacanza) | ✅ | task/T3b-scenarios | dipende da T3a |
| T4 | Design system + componenti | ✅  | task/T4-design-system | unito a main |
| T5 | Router, Home, Impostazioni | ✅ | task/T5-app-shell | unito a main |
| T6 | Flusso del round (intro, asta, giudice, risultato) | ✅ | task/T6-T7-game-screens | unito a main |
| T7 | Schermata finale funzionale | ✅ | task/T6-T7-game-screens | unito a main |
| T8 | Grafica e animazioni | ✅ | task/T8-visuals | unito a main; resta da provare su telefono vero e Lighthouse |
| T9 | Audio | ✅ (da ascoltare) | task/T9-audio | unito a main; tutto sintetizzato, non ascoltato da nessuno |
| T10 | QA e rilascio | 🟡 | task/T10-qa | in corso |
| T11 | Pacchetto scenari temi 4–11 | 🟡 | task/T11-scenarios | in corso |
| T12 | Pacchetto scenari temi 12–19 | ✅ | task/T12-scenarios | 8 scenari, da unire a main |
| T13+ | Altri pacchetti fino a 50 | ⬜ | | |

Scenari pubblicati: **11 / 50** (3 + 8 di T12; sommare gli 8 di T11 dopo il merge)

## Diario delle sessioni

### 2026-11-15 — Design
- Definite con l'utente le regole di gioco, il formato degli scenari, le schermate, la grafica e l'audio.
- Scritti CLAUDE.md, GAME_DESIGN.md, ARCHITECTURE.md, ROADMAP.md, DECISIONS.md, SCENARIO_IDEAS.md.
- Creati 10 agenti in `.claude/agents/` con modello ed effort espliciti.
- Prossimo passo: T0 con l'agente `scaffolder`.

### 2026-11-15 — T0 Scaffold
- Creata la struttura di ARCHITECTURE §2: tutti i moduli di engine/ui/fx/audio/css sono segnaposto (`export {};` o commento) con indicato il task che li implementerà.
- `tools/serve.mjs` (server statico senza dipendenze, porta 8080), `tools/validate-scenarios.mjs` (STUB: passa solo con `scenarios/index.json` = `{ "scenarios": [] }`; il validatore vero è T3a, che deve anche definire/confermare la forma di index.json), `tests/smoke.test.mjs` (segnaposto, può essere rimosso quando ci sono test veri).
- `package.json`: `"type": "module"`, wrangler rimosso, lockfile rigenerato (nessuna dipendenza). Lo script `test` è `node --test` e NON `node --test tests/`: con Node 22 il percorso di directory fallisce (lo tratta come modulo), mentre `node --test` senza argomenti scopre `tests/*.mjs` e `*.test.*` su Node 20 e 22.
- `ci.yml` (validate + test, Node 20) e `pages.yml` (deploy della root da main). Non ancora eseguiti: manca il remote.
- Per chiudere "Pages attivo" servono i comandi `gh` (repo, push, `gh api -X POST repos/{owner}/{repo}/pages -f build_type=workflow`), da eseguire solo su richiesta dell'utente.

### 2026-11-15 — Fasi 0 e 1
- T0 unito a main; repo pubblico su GitHub, CI attiva, sito su https://diegopirovanoit.github.io/buy_your_build/
- T1+T2 (motore, 56 test), T3a (validatore, 53 test), T4 (design system e componenti) uniti a main.
- Revisione della Fase 1 (code-reviewer): motore d'asta corretto (fuzz su 50.000 aste); trovate trappole nel contratto di `finishRound` e problemi minori → correzioni in corso sul branch `task/phase1-review-fixes`.
- T3b (3 scenari) in corso.
- **Limite dell'ambiente**: nessun browser disponibile per gli agenti. L'aspetto visivo di `dev/components.html` e delle schermate NON è mai stato verificato a occhio.

### 2026-11-15 — Fasi 2 e 3
- Correzioni della revisione di Fase 1 e T3b (3 scenari) uniti a main.
- Browser per gli agenti: Playwright + Chromium headless in `/tmp/byb-pw` (vedi CLAUDE.md). Da qui in poi le schermate sono verificate con screenshot reali.
- T5 (ossatura, home, impostazioni) e T6+T7 (intro, asta, giudice, risultato, finale) uniti a main: la partita completa è giocabile e pubblicata. 146 test.
- Revisione Fasi 2–3: parziale (vedi docs/REVIEW_PHASE2-3.md), correzioni unite il 2026-12-05.

### 2026-12-05 — Alternanza dell'apritore (D16)
- Su richiesta dell'utente il primo apritore non è più sorteggiato: round dispari → G1, pari → G2, alternanza oggetto per oggetto dentro il round, rivincita da G1. Rimosso `currentOpener` da GameState (ARCHITECTURE §4.4 aggiornato); l'apritore corrente è `round.auction.opener`. La UI non usava il campo.
### 2026-12-05 — Correzioni revisione Fasi 2–3 (unito a main)
- Corretti i punti 1–11 di `docs/REVIEW_PHASE2-3.md`: blocco doppio tap nel giudizio; `round:end.tieBreak` = `null` col giudice umano; tasto indietro (pushState/popstate -> conferma di abbandono, in `main.js`); modale con focus trap e ripristino del focus; router senza import dalla UI; contatore `mountId` per montaggio; pulizia del modale in `final`; `events.js` cattura le promise rifiutate; rivincita da una sola fonte (`game.settings`); impostazioni salvabili anche se `index.json` non si carica.
- Nuovi eventi (ARCHITECTURE §6): `turn:change { player, index, opening }`, `judge:drumroll { side, shuffled }` (prima di `judge:verdict`, nessuna pausa: T8 può aggiungerla), `item:assigned.gift`. Nuovo test `tests/events.test.mjs`.
- Per T8/T9: agganciarsi a questi eventi; `confirmLeave(ctx)` è esportata da `ui/components.js`.

### 2026-12-05 — T8 Grafica e animazioni (branch task/T8-visuals, non unito)
- Nuovo `css/fx.css` (caricato prima di `audio.css`) + `js/fx/` (`animations.js` = `initFx()` chiamato da `main.js`, `transitions.js`, `auctionFx.js`, `judgeFx.js`, `finale.js`, `util.js`). Ritocchi: `tokens.css` (font display, `--gold-deep`, `--ease-back`), `base.css` (sfondo spostato nel livello fisso `.stage` di `index.html`: niente `background-attachment: fixed`), `.btn` in `components.css`, `components.js` (`applyScenarioTheme` tinge anche le luci; `data-mode` e rimbalzo sul cursore; `item-card marquee`), `judge.js` (hook `data-side`/`data-item-id`, suspense), `final.js` (finale a stadi).
- **Suspense del giudice**: `judge.js` emette `judge:drumroll`, poi `await playSuspense()` (1,4 s max, tocco per saltare, nessuna con reduced-motion), poi registra il verdetto. Controlli bloccati con `busy`, controllo `mountId` dopo l'attesa. L'audio (T9) può quindi far durare il rullo fino a `judge:verdict`.
- Finale (~3,6 s, tocco per saltare): "E il vincitore è…" -> nome sotto il faro -> carte con contatori -> coriandoli + resto. Con reduced-motion tutto subito, niente coriandoli.
- Il tema per scenario esisteva già (`theme.accent`, `scenarioAccent`): ora tinge anche le luci di scena e i titoli dell'intro.
- Verificato con Playwright (porta 8180): partite complete auto e giudice umano a 375x760 e 1280x800, anche con `reducedMotion: reduce`, zero errori/avvisi in console; screenshot guardati per home, intro, asta (apertura, controfferta, martelletto, volo, risultato), giudizio (suspense, rivelazione, verdetto), risultato, finale a tutte le fasi, dettaglio punteggi. Prova di salto con tocco per suspense e finale. `npm test` 150 verdi, `npm run validate` ok.
- **Non verificato**: fluidità su telefono vero, Lighthouse (obiettivo ≥ 90 di ROADMAP), regolazione dei tempi a orecchio insieme all'audio. Conflitti di merge probabili ma piccoli con T9 in `main.js` (una riga di import + `initFx()`) e `index.html` (link a `fx.css`, div `.stage`).
- Note per chi viene dopo: i testi "LO PRENDO" / "LO DO ALL'ALTRO" / "GRATIS" sopra il riepilogo dell'offerta sono in `fx.css` (`::before`). `dev/components.html` non carica `fx.css`.

## Problemi aperti / domande per l'utente
- Nessuno ha ancora ascoltato l'audio né provato il gioco su un telefono vero: serve una prova umana.

## Note T9 (audio)
- `js/audio/` (audio.js, sfx.js, music.js), `css/audio.css`, `CREDITS.md`; `main.js` chiama `audio.init()`. Nessun file audio.
- Eventi: click, round:start, item:reveal, offer:made (tensione cresce con l'importo; regalo = suono diverso), turn:change (ping, acuto per p2, non all'apertura), offer:accepted, item:assigned (martelletto + oggetto, o trappola regalata se `gift`), money:change (cassa), judge:drumroll (rullo; `judge:verdict` lo suona solo se manca il drumroll), judge:reveal (crash + pop), round:end (fine round o pareggio se winner non e' p1/p2; rullo breve in auto), game:end (fanfara o pareggio).
- Muto = sfxOn e musicOn insieme, persistito. Anteprima in tempo reale nelle impostazioni. `?audiodebug` espone `window.__bybAudio` / `__bybAudioLog`.
- Bug trovato: ricostruire l'icona del pulsante muto durante il pointerdown annullava il click; corretto.
- Da ascoltare: bilanciamento volumi, gradevolezza dopo 30 minuti, musica, rullo e fanfara.
