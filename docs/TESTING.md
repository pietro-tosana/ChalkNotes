# Come provare ChalkNotes (PC e iPhone/iPad)

## A. Anteprima online (consigliata): sempre l'ultima versione di `dev`

Indirizzo: **https://pietro-tosana.github.io/chalknotes/**

Ogni push sul branch `dev` avvia il workflow `.github/workflows/deploy.yml`: controlli
(typecheck e unit test), build e pubblicazione su GitHub Pages in circa 1–2 minuti.
L'avanzamento si vede nella scheda **Actions** del repository.

### Configurazione (una volta sola, dal browser)

1. Repository → **Settings → Pages** → *Build and deployment* → *Source*: **GitHub Actions**.
2. Repository → **Settings → Environments → github-pages** → *Deployment branches and tags*:
   aggiungi la regola per il branch **`dev`** (di default è ammesso solo `main`).
3. Scheda **Actions** → *Deploy preview (GitHub Pages)* → **Run workflow** su `dev`
   (oppure aspetta il prossimo push).

### Sul PC
Apri l'indirizzo in Chrome o Edge. Per installarla come app: icona "Installa" nella barra
degli indirizzi.

### Su iPhone / iPad
1. Apri l'indirizzo in **Safari** (l'installazione funziona solo da Safari).
2. Tocca **Condividi → Aggiungi alla schermata Home**.
3. Apri ChalkNotes dall'icona: è a schermo intero e funziona offline.
4. Prova offline: attiva la modalità aereo, chiudi e riapri l'app, crea un progetto.

### Come capire se stai vedendo l'ultima versione
In fondo alla lista dei progetti c'è **Versione `abc1234 · data`**: deve corrispondere
all'ultimo commit di `dev` (lo vedi su GitHub o con `git log -1 --oneline`).

Quando esce una nuova versione, l'app mostra **"Nuova versione disponibile → Aggiorna"**.
Su iPhone il controllo avviene all'apertura: se non compare, chiudi l'app dal multitasking
e riaprila (a volte servono due aperture).

I dati restano solo sul dispositivo: progetti su PC e su iPhone sono separati
(la sincronizzazione è prevista nella Fase 2).

## B. In locale sul PC (VS Code)

```bash
git clone -b dev https://github.com/pietro-tosana/chalknotes.git
cd chalknotes
npm install
npm run dev
```
Apri http://localhost:5173. Le modifiche al codice si vedono subito (hot reload).

Per scaricare gli avanzamenti pubblicati su `dev`:
```bash
git pull
npm install   # solo se package.json è cambiato
```

### Il telefono sulla stessa Wi-Fi del PC
```bash
npm run dev:lan
```
Vite stampa un indirizzo `Network: http://192.168.x.x:5173`: aprilo in Safari sull'iPhone.
Su Windows può comparire la richiesta del firewall: consenti l'accesso alle reti private.
Limite: è HTTP, quindi niente offline né installazione. Per quelle usa l'anteprima online (A).

### Test automatici
```bash
npm test                          # unit test
npx playwright install chromium   # solo la prima volta
npm run e2e                       # end-to-end su viewport iPhone 11
```

## C. Playback (ripasso della sequenza)

Nell'editor, il pulsante giallo **▶** accanto ad *Adatta* avvia il playback: la parete
intera, i movimenti che si illuminano uno alla volta con clip, riposi e respiri al loro
posto, e in basso arto, presa e nota del passo corrente.

- **Pausa / Riproduci**, **◀ / ▶** per un passo alla volta, **Lenta / Normale / Veloce**.
- Tocca un nodo sulla parete per saltare a quella mossa. Durante il playback non si modifica
  nulla; **✕** torna all'editor nella vista di prima.
- I layer nascosti restano fuori dal playback (es. nascondi *Tattica* per ripassare solo le
  mosse). Lo schermo resta acceso mentre la sequenza scorre.

## D. Diario del progetto

Nell'editor l'icona **libro** in alto apre il **diario**: in cima la panoramica della via
(immagine del beta, grado, area e falesia, stato "In progetto" o "Chiuso il …", punto più alto
"mossa 12 di 18", tentativi, giornate, mossa critica, motivi delle cadute). Lo trovi anche dal
**⋯** di un progetto e dalla Home.

Sotto ci sono le giornate, dalla più recente. In **Oggi** scrivi la nota della giornata
(condizioni, sensazioni, cosa provare): si salva da sola. Tocca la nota di un altro giorno per
modificarla, e un tentativo per cambiarne motivo o nota, o per eliminarlo.

**Registra tentativi** riporta alla parete in modalità registrazione, con due pulsanti:

- **Caduto**: tocca sulla parete la presa dove sei caduto (oppure **Senza presa** e scegli
  la mossa), poi il motivo (piede scivolato, presa mancata, ghisa…) e una nota facoltativa.
- **Top!** (boulder) o **Catena!** (lead): un tocco e il tentativo è salvato.

Ogni giorno è una sessione nuova. **Annulla** in alto toglie l'ultimo tentativo. L'icona
**libro** in basso torna al diario, **✕** torna all'editor. Tutto è nel progetto, quindi anche
nel backup JSON.

## E. Backup dei progetti (consigliato su iPhone)

iOS può cancellare i dati dei siti, quindi tieni un backup dei progetti importanti:

1. In **I miei progetti** tocca **⋯** sulla scheda del progetto → **Esporta backup** →
   **Condividi** (AirDrop, File, mail…) oppure **Scarica**. Dall'editor c'è anche **Esporta**
   (icona in alto a destra). Il file `.chalknotes.json` contiene tutto, foto compresa.
   **⋯ → Condividi immagine** crea invece un PNG con la parete intera, i layer visibili e il
   nome della via. Sempre da **⋯** puoi **Duplicare** (stesso beta, diario vuoto) o **Eliminare**.
2. Per riaprirlo: **I miei progetti → + → Importa da file** (oppure **Profilo → Importa da file**)
   e scegli il file. Se il progetto è già sul
   dispositivo puoi scegliere **Tieni entrambi** (diventa una copia) o **Sostituisci**.
