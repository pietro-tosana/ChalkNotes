# How to try ChalkNotes (PC and iPhone/iPad)

## A. Online preview (recommended): always the latest `dev`

Address: **https://pietro-tosana.github.io/chalknotes/**

Every push to the `dev` branch runs the `.github/workflows/deploy.yml` workflow: checks
(typecheck and unit tests), build and publishing to GitHub Pages in about 1–2 minutes.
Progress shows in the repository's **Actions** tab.

### Setup (once, from the browser)

1. Repository → **Settings → Pages** → *Build and deployment* → *Source*: **GitHub Actions**.
2. Repository → **Settings → Environments → github-pages** → *Deployment branches and tags*:
   add a rule for the **`dev`** branch (by default only `main` is allowed).
3. **Actions** tab → *Deploy preview (GitHub Pages)* → **Run workflow** on `dev`
   (or wait for the next push).

### On a PC
Open the address in Chrome or Edge. To install it as an app: the "Install" icon in the
address bar.

### On iPhone / iPad
1. Open the address in **Safari** (installing only works from Safari).
2. Tap **Share → Add to Home Screen**.
3. Open ChalkNotes from the icon: it runs full screen and works offline.
4. Offline check: turn on airplane mode, close and reopen the app, create a project.

### Language
The app starts in English. **Profile → Language** switches it to Français, Español or
Italiano straight away; the choice is kept on the device.

### How to tell you are on the latest version
**Profile** ends with **Version `abc1234 · date`**: it must match the latest commit on `dev`
(see it on GitHub or with `git log -1 --oneline`).

When a new version is out, the app shows **"New version available → Update"**.
On iPhone the check runs when the app opens: if it does not show up, close the app from the
app switcher and reopen it (sometimes it takes two launches).

Data stays on the device only: projects on the PC and on the iPhone are separate
(sync is planned for milestone M6).

## B. Locally on the PC (VS Code)

```bash
git clone -b dev https://github.com/pietro-tosana/chalknotes.git
cd chalknotes
npm install
npm run dev
```
Open http://localhost:5173. Code changes show up immediately (hot reload).

To get the progress published on `dev`:
```bash
git pull
npm install   # only if package.json changed
```

### The phone on the same Wi-Fi as the PC
```bash
npm run dev:lan
```
Vite prints an address `Network: http://192.168.x.x:5173`: open it in Safari on the iPhone.
On Windows a firewall prompt may appear: allow access on private networks.
Limit: it is HTTP, so no offline mode and no install. For those use the online preview (A).

### Automated tests
```bash
npm test                          # unit tests
npx playwright install chromium   # first time only
npm run e2e                       # end-to-end on an iPhone viewport (in English)
```

## C. Playback (rehearsing the sequence)

In the editor, the yellow **▶** button next to *Fit* starts playback: the whole wall, the
moves lighting up one at a time with clips, rests and breaths in place, and at the bottom
the limb, hold and note of the current step.

- **Pause / Play**, **◀ / ▶** for one step at a time, **Slow / Normal / Fast**.
- Tap a node on the wall to jump to that move. Nothing can be edited during playback;
  **✕** goes back to the editor with the previous view.
- Hidden layers stay out of playback (e.g. hide *Tactics* to rehearse only the moves).
  The screen stays on while the sequence plays.

## D. Project diary

In the editor the **book** icon at the top opens the **diary**: at the top the overview of
the line (beta picture, grade, area and crag, status "Projecting" or "Sent on …", high point
"move 12 of 18", attempts, days, crux move, fall reasons). You also find it in a project's
**⋯** and on Home.

Below are the days, newest first. In **Today** write the day note (conditions, feelings,
what to try): it saves by itself. Tap another day's note to edit it, and an attempt to change
its reason or note, or to delete it.

**Log attempts** goes back to the wall in logging mode, with two buttons:

- **Fell**: tap the hold where you fell on the wall (or **No hold** and pick the move), then
  the reason (foot slipped, missed the hold, pumped…) and an optional note.
- **Topped!** (boulder) or **Sent!** (lead): one tap and the attempt is saved.

Every day is a new session. **Undo** at the top removes the last attempt. The **book** icon
at the bottom goes back to the diary, **✕** goes back to the editor. Everything lives in the
project, so it is in the JSON backup too.

## E. Project backups (recommended on iPhone)

iOS can clear site data, so keep a backup of your important projects:

1. In **My projects** tap **⋯** on the project card → **Export backup** →
   **Share** (AirDrop, Files, email…) or **Download**. The editor also has **Export**
   (icon at the top right). The `.chalknotes.json` file holds everything, photo included.
   **⋯ → Share image** instead makes a PNG with the whole wall, the visible layers and the
   route name. From **⋯** you can also **Duplicate** (same beta, empty diary) or **Delete**.
2. To reopen it: **My projects → + → Import from file** (or **Profile → Import from file**)
   and pick the file. If the project is already on the device you can choose **Keep both**
   (it becomes a copy) or **Replace**.
