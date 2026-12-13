# ChalkNotes

*(Alternative di naming per il progetto: **SendBook**, **CruxCanvas**, **ChalkNotes**, **Beta Blueprint**)*



> Il quaderno digitale interattivo per arrampicatori: scomponi, visualizza, memorizza e condividi i movimenti dei tuoi progetti su roccia.



---



## 1. Il Problema e la Visione

Esistono decine di applicazioni per trovare falesie (*topo*) o registrare i gradi saliti (*ticklist*), ma manca uno strumento dedicato al processo mentale e motorio che porta alla chiusura di un progetto al limite: **lo studio del beta**. 

Oggi chi lavora un blocco duro, il crux di una via sportiva o una via lunga usa ancora taccuini di carta o scarabocchia screenshot sul telefono.



**The BetaNotebook** digitalizza questo processo. Non mostra semplicemente *dove sale la linea*, ma permette di mappare *come si scala ogni singolo movimento*, organizzando appigli, piedi, moschettonaggi, respirazione e note sui tentativi in **layer interattivi** separati.



---



## 2. Versione Essenziale (MVP - Fase 1)

*Nota per lo sviluppo (Claude Code): Questa sezione definisce il perimetro rigoroso della prima versione funzionante da costruire. L'obiettivo dell'MVP è permettere a uno scalatore di mappare un crux in meno di 2 minuti direttamente in falesia.*



### Funzionalità Core dell'MVP

1. **Gestione Progetti (Locale / Offline-First):**

   - Creazione di un progetto con metadati base: Nome via/blocco, Grado, Stile (Boulder, Lead, Multi-pitch), Falesia/Settore.

   - Salvataggio locale immediato (funzionamento garantito senza connessione internet).



2. **Dual-Mode Canvas (La Tela Interattiva):**

   - **Modalità Foto-Overlay:** Caricamento di una foto della parete (con opzione automatica di desaturazione B/N e aumento contrasto per far risaltare i marker colorati).

   - **Modalità Blueprint (Griglia Astratta):** Tela schematica pulita per disegnare sequenze quando non si ha una foto o quando la prospettiva dal basso schiaccia la parete (es. tetti o vie lunghe).

   - Controlli touch/mouse fluidi: Zoom, Pan (trascinamento visuale) e Tap/Click per piazzare elementi.



3. **Piazzamento Nodi e Icone Presa:**

   - Selezione rapida dell'arto: `Mano SX` | `Mano DX` | `Piede SX` | `Piede DX` (codificati per colore/bordo).

   - Tipologia di presa tramite icone essenziali: Tacca (Crimp), Svaso (Sloper), Pinza (Pinch), Bidito/Tasca (Pocket), Verticale/Sidepull, Rovescio (Undercling), Tallonaggio (Heel Hook), Aggancio di punta (Toe Hook).

   - Numerazione automatica o manuale della sequenza dei movimenti (1, 2, 3...).

   - Micro-nota associabile a ogni singolo nodo (es. *"pollice bloccato sul cristallo a sx"*, *"spalmare alto"*).



4. **Sistema a Layer (Attivabili / Disattivabili):**

   - **Layer 1 - Movimenti:** Mani, piedi, numeri di sequenza e linee/frecce di connessione.

   - **Layer 2 - Tattica:** Icone per punti di **Moschettonaggio (Clip)**, zone di **Riposo/Scrollata (Rest)** e promemoria **Respirazione**.

   - **Layer 3 - Note Crux / Diario:** Indicatori dei punti di caduta frequenti o note tecniche generali sulla sezione.



5. **Esportazione e Backup Rapido:**

   - Salvataggio dello stato del progetto come oggetto **JSON** strutturato (non come immagine piatta), così da poterlo modificare in qualsiasi momento.

   - Esportazione rapida in PNG (snapshot visivo con i layer attivi) o file JSON condivisibile.



### Stack Tecnologico Consigliato per l'MVP

- **Frontend:** Web App Responsive / PWA (React + TypeScript + Vite + Tailwind CSS) progettata *Mobile-First* per l'uso con una mano in falesia.

- **Motore Grafico Canvas:** `Konva.js` (`react-konva`) oppure `Fabric.js` per gestione nativa di layer vettoriali, zoom/pan su mobile e serializzazione JSON immediata.

- **Storage Locale:** `IndexedDB` (tramite `Dexie.js`) per salvare immagini e JSON dei progetti in totale assenza di rete.



---



## 3. Roadmap di Sviluppo



### Fase 1: MVP - Personal Beta Notebook (Locale)

- Costruzione del Canvas interattivo (Foto B/N + Griglia Blueprint).

- Set base di icone prese + distinzione Mani/Piedi SX/DX.

- Gestione Layer (Movimenti vs Tattica/Clip/Riposi).

- Persistenza locale Offline-First via IndexedDB ed export JSON/PNG.



### Fase 2: Diario dei Tentativi & Visualizzazione Mentale

- **Modalità Playback ("Mental Rehearsal"):** Pulsante *Play* che illumina in sequenza temporizzata i movimenti (1 -> 2 -> Clip -> 3 -> Respiro...) per aiutare lo scalatore a memorizzare e visualizzare la sequenza prima di partire.

- **Session & Attempt Tracker:** Diario integrato per registrare i tentativi di giornata legando ogni caduta a uno specifico movimento sulla mappa (es. *"Tentativo 4: caduto sul mov. 12 per piede scivolato"*).

- **Sync Cloud & Account Utente:** Integrazione backend (es. Supabase) per sincronizzare i progetti tra smartphone e computer appena torna la connessione.



### Prima dell'apertura a utenti e community (rifiniture funzionali)

*Tutte le modifiche di funzionalità si chiudono qui, prima di aprire account e parte community.*

- ✅ **Lati della via sul blueprint:** bordi di roccia tratteggiati ai lati del foglio, una linea di base e qualche fessura, uguali su parete, miniature ed export. Sono uno schizzo (non per forza la parete reale) e si possono spegnere da Sfondo.
- ✅ **Lingua come impostazione:** in Profilo › Impostazioni la lingua si sceglie da un menu a tendina.
- **Note audio sul progetto:** registrare un breve vocale (es. a fine tentativo, con le mani piene di magnesite) e riascoltarlo dal diario o dalla parete. L'audio resta un Blob locale come le foto (mai dentro il documento JSON) e l'export lo include.
- **Sfondi blueprint per tipo di roccia:** scegliere la roccia della falesia e avere un foglio con colori e texture che ricordano l'ambiente: granito (grigio chiaro e cristalli, tipo Val di Mello o Yosemite), gneiss (bande scure, tipo Valle dell'Orco), calcare grigio (Finale, Arco), calcare rosso/giallo (strapiombi tipo Ceüse, Siurana, Kalymnos), area blocchi (arenaria e sabbia, tipo Fontainebleau). Il tipo di roccia potrà arrivare in automatico dal database condiviso delle falesie (vedi Fase 3).



### Fase 3: Il "Beta Forum" & Integrazione Database Falesie

- **Integrazione Open Database:** Collegamento alle API/dataset open-source di **OpenBeta** o **TheCrag** per associare i progetti a vie e blocchi reali già censiti nel mondo.

- **Database condiviso di settori e vie (piano):** quando si crea un progetto si cerca la falesia, il settore o la via in un catalogo comune, così tutti gli utenti puntano allo stesso record. È la base per raggruppare i beta della stessa via in Esplora e per una mappa dei progetti.
  - *Fonti dati.* **OpenBeta**: API GraphQL aperta (`api.openbeta.io`), dati in pubblico dominio (CC0), molto ricca negli USA ma ancora scarsa in Europa. **OpenStreetMap / OpenClimbing.org**: falesie, settori e vie mappati in OSM (tag `climbing=*`), buona copertura in Europa e in Italia, licenza ODbL (attribuzione e condivisione dei dati derivati). **TheCrag**: API solo su accordo, oggi chiusa alle app non commerciali, licenza CC BY-NC-SA e niente cache sul server, quindi non utilizzabile per ora. **8a.nu**: nessuna API pubblica, resta il link alla pagina della via e l'import CSV della ticklist.
  - *Architettura.* Un catalogo nostro nel backend della M6 (tabelle area › falesia › settore › via, con coordinate, tipo di roccia, grado, e per ogni record la fonte e l'id esterno). Si popola importando OpenBeta e OSM per regione; gli utenti aggiungono settori e vie mancanti, che diventano subito visibili a tutti e passano da un controllo dei doppioni.
  - *Nell'app.* Il modulo del progetto ha una ricerca "Falesia o via" con suggerimenti dal catalogo; scegliendo un risultato il progetto salva un riferimento stabile (`meta.routeRef`, nuova versione dello schema) e compila area, falesia e settore. Offline resta il testo libero di oggi, con una cache delle falesie usate di recente.
  - *Esplora e mappa.* ✅ In Esplora c'è già una mappa stilizzata (SVG, senza tile, funziona offline) con un segnaposto per falesia dei propri progetti collegati; gli amici arrivano con gli account. Esplora raggruppa i progetti per via del catalogo, non più per testo. La mappa (MapLibre + tile OSM) mostra le falesie con progetti, solo per chi sceglie di renderli pubblici, con la posizione della falesia e mai quella personale.
  - *Passi.* 1) ✅ Ricerca su OpenBeta e OSM direttamente dall'app (per nome e "vicino a me", falesia › settore › via), senza backend. 2) ✅ `meta.location` nello schema (v7): riferimenti con fonte e id esterno + coordinate della falesia; se la via manca si sceglie la falesia o il settore e si scrive il nome, se manca anche la falesia si salva la posizione del telefono. 3) Catalogo nel backend insieme alla M6, importando i record già collegati. I server pubblici di Overpass sono pensati per un uso leggero (qualche decina di richieste al giorno per app): vanno bene per il quaderno personale, non come backend di un'app pubblica. Il catalogo nostro si costruisce dagli estratti OSM (Geofabrik, per regione, aggiornati ogni settimana) e da un import di OpenBeta, e la ricerca dell'app interroga quello. 4) Esplora per via e mappa. 5) Contributi degli utenti e moderazione.

- **Ponte con 8a.nu:** Importazione della propria ticklist/progetti tramite CSV esportato da 8a.nu e possibilità di linkare l'URL pubblico 8a.nu della via come chiave di raggruppamento dei beta della community.

- **Pubblicazione e "Fork" dei Beta:** Condivisione pubblica dei propri schemi; gli altri utenti possono "clonare" un beta esistente nel proprio notebook e modificarlo per adattarlo a sé.



---



## 4. Zona Brainstorming (Backlog Idee, Integrazioni & Sviluppi Futuri)

*Archivio di funzionalità avanzate esplorate in fase di ideazione, da valutare ed estrarre nelle iterazioni successive all'MVP.*



### Morfologia e Filtri Intelligenti (Community)

- **Filtro Morfologico sul Forum:** Ogni beta condiviso porta con sé i tag fisici dell'autore (**Altezza**, **Ape Index / Fattore Scimmia**, **Stile predominante**: statico/flessibilità vs dinamico/forza dita). Chi cerca un beta può filtrare solo quelli creati da climber con leve simili alle proprie.

- **Confronto Side-by-Side:** Visualizzare due beta diversi sulla stessa foto della parete per confrontare una méthode "per alti" con una "per bassi".



### Meteo, Condizioni e Statistiche di Progetto

- **Tracking Condizioni Ambientali:** Registrazione di temperatura, umidità, direzione del vento e orari di ombra/sole della parete a ogni sessione, per capire con quali condizioni si ottiene l'aderenza migliore sul progetto.

- **Heatmap delle Cadute:** Visualizzazione grafica sul disegno di quali movimenti hanno causato più cadute nel corso delle settimane, evidenziando il vero collo di bottiglia fisico o tecnico.



### Discipline Specifiche (Trad, Multi-pitch, Indoor)

- **Modalità Vie Lunghe (Multi-pitch Concatenation):** Raggruppare più canvas in sequenza ("Tiro 1", "Tiro 2", "Tiro 3"...) con note dedicate alle soste, gestione attrito corde e logistica di calata.

- **Layer Trad / Alpinismo:** Set di icone dedicato alle protezioni veloci con codice colore standardizzato (es. misure Camalot/Friend, Nut, fettucce) da posizionare sulle fessure della foto per non dover indovinare il materiale a vista durante il tentativo redpoint.

- **Uso su Spray Wall Indoor:** Adattamento rapido per salvare blocchi personali tracciati sul pannello di allenamento in palestra, con tag sull'inclinazione del muro.



### UX da Falesia & Funzioni Smart

- **Voice-to-Beta:** Dettatura vocale rapida a fine tentativo (mentre si è ancora appesi o appena scesi, con le mani sporche di magnesite) che trascrive automaticamente le note sul movimento selezionato.

- **Indicatori Dinamici del Corpo:** Simboli specifici per posizionamenti complessi del baricentro: *Lolotte (Drop-knee)*, *Bandiera (Flag)*, *Incrocio*, *Incastro di ginocchio (Kneebar)* con indicazione se serve ginocchiera DX/SX, *Spallata (Gaston)*, *Dinamico/Lancio*.

- **Video-Sync Leggero:** Possibilità di allegare una breve clip video locale (5-10 secondi) a uno specifico cluster di nodi sulla mappa per rivedere l'esecuzione reale del crux accanto allo schema disegnato.



---



## Sviluppo

Requisiti: Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:lan      # raggiungibile dal telefono sulla stessa Wi-Fi (senza offline: serve HTTPS)
npm test             # unit test (Vitest)
npx playwright install chromium   # solo la prima volta
npm run e2e          # test end-to-end su viewport iPhone 11 (build + offline)
npm run build        # build di produzione in dist/ (PWA)
```

Beta per i tester (da `main`): https://pietro-tosana.github.io/ChalkNotes/
Anteprima dell'ultima versione di `dev`: https://pietro-tosana.github.io/ChalkNotes/dev/

Come provarla su PC e iPhone: [`docs/TESTING.md`](./docs/TESTING.md).
Le regole architetturali del progetto sono in [`CLAUDE.md`](./CLAUDE.md).
