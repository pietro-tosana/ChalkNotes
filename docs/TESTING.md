# How to try ChalkNotes (PC and iPhone/iPad)

## A. Online: the beta and the dev preview

| Link | Built from | For |
|---|---|---|
| **https://pietro-tosana.github.io/ChalkNotes/** | `main` | testers: the beta, changes only when a new beta is released |
| **https://pietro-tosana.github.io/ChalkNotes/dev/** | `dev` | the owner: every push, to follow progress |

The path is case-sensitive: `/ChalkNotes/` like the repository name; `/chalknotes/` is a 404.

A push to `main` or `dev` runs `.github/workflows/deploy.yml`: checks (typecheck and unit tests)
on the pushed branch, then both apps are built and published together in about 2–3 minutes.
Progress shows in the repository's **Actions** tab.

The two apps share the site, but not their data: the preview keeps its projects in its own
database (`chalknotes-dev`), so a newer schema on `dev` never locks the beta out. To move a
project across, export it from one and import it in the other. On the Home Screen the preview
is called **CN dev**.

### Releasing a beta
1. Set `version` in `package.json` (`1.0.0-beta.5` shows as **Beta 5** in Profile).
2. Write the release's **"What's new"**: the text under `news` in the four files of `src/i18n/`,
   a new id in `LATEST_NEWS` (`src/store/onboarding.ts`) and the same id in
   `tests/e2e/returning-user.json`.
3. Open a pull request `dev` → `main` and merge it: the root link updates, testers get
   **"New version available → Update"**, then the "What's new" sheet once.

### Feedback from testers
**Profile → Send feedback** opens a short form (problem / idea / other, message, optional name or
email). It is mailed through [Web3Forms](https://web3forms.com) (free, 250 messages a month) with
the app version and the phone model added. Two repository variables (Settings → Secrets and
variables → Actions → *Variables*) set it up, read at build time, so re-run the deploy after
changing them:

- **`FEEDBACK_KEY`**: the Web3Forms access key. Get it on web3forms.com by entering the address
  that should receive the messages: the key arrives by mail. It is an alias of that mailbox, safe
  to have in the app's code. Without it the form is replaced by "send as an email".
- **`FEEDBACK_TO`**: the same address, for "Send it as an email instead" (offline, to attach a
  screenshot, or if the form service is down).

Without either variable the section is hidden. A send that gets no answer in 15 s is given up
and offers the email instead. (FormSubmit was tried first and dropped: in December 2026 its
server was often down and sends hung.)

### Setup (once, from the browser)

1. Repository → **Settings → Pages** → *Build and deployment* → *Source*: **GitHub Actions**.
2. Repository → **Settings → Environments → github-pages** → *Deployment branches and tags*:
   allow both **`main`** and **`dev`**.
   Optionally add the **`FEEDBACK_KEY`** and **`FEEDBACK_TO`** variables (see *Feedback from testers* above).
3. **Actions** tab → *Deploy (GitHub Pages)* → **Run workflow** on `dev`
   (or wait for the next push).

### The community server (once)

Without these the site is built without the community.

1. Create a free account on [Cloudflare](https://dash.cloudflare.com/sign-up) and open **Workers &
   Pages** once, so that the account gets its `workers.dev` address.
2. **Account API tokens → Create Token**, template *Edit Cloudflare Workers*, plus the permission
   **D1: Edit**.
3. Repository → **Settings → Secrets and variables → Actions**. Secrets: **`CLOUDFLARE_API_TOKEN`** and
   **`CLOUDFLARE_ACCOUNT_ID`**. Variable: **`COMMUNITY_CONTACT`**, the name and email shown on the
   privacy page.
4. Run the workflow: it creates a database in the EU for the preview (and one for the beta, once
   `main` has the server) and deploys it.
5. Choose your username in the app, then put it in the variable **`COMMUNITY_MODERATORS`** (several:
   separated by commas) and run the workflow again: Profile shows *Moderation*. The preview and the
   beta are separate, so choose the same name in both.

### On a PC
Open the address in Chrome or Edge. To install it as an app: the "Install" icon in the
address bar.

### On iPhone / iPad
1. Open the address in **Safari** (installing only works from Safari).
2. Tap **Share → Add to Home Screen**.
3. Open ChalkNotes from the icon: it runs full screen and works offline.
4. Offline check: turn on airplane mode, close and reopen the app, create a project.

### Language
The app starts in English. **Profile → Settings → Language** switches it to Français, Español or
Italiano straight away; the choice is kept on the device.

### How to tell you are on the latest version
**Profile** ends with **Version Beta 5 · `abc1234 · date`** (on the preview: **Beta 5 (dev
preview)**): the commit must match the latest one on that branch (see it on GitHub or with
`git log -1 --oneline`).

When a new version is out, the app shows **"New version available → Update"**.
On iPhone the check runs when the app opens: if it does not show up, close the app from the
app switcher and reopen it (sometimes it takes two launches).

Data stays on the device only: projects on the PC and on the iPhone are separate. To move one
across, export a backup and import it on the other device (section E).

## B. Locally on the PC (VS Code)

```bash
git clone -b dev https://github.com/pietro-tosana/ChalkNotes.git
cd ChalkNotes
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

### The community on the PC
```bash
npm run community                                      # server on localhost:8787, data in server/.data
COMMUNITY_URL=http://localhost:8787 npm run dev        # the app, talking to it
```

### Automated tests
```bash
npm test                          # unit tests
npx playwright install chromium   # first time only
npm run e2e                       # end-to-end on an iPhone viewport (in English)
```

## C. Playback (rehearsing the sequence)

In the editor, the green **▶** button at the top right of the wall, above *Fit*, starts playback: the whole wall, the
moves lighting up one at a time with clips, rests and breaths in place, and at the bottom
the limb, hold and note of the current step.

- **Pause / Play**, **◀ / ▶** for one step at a time, **Slow / Normal / Fast**.
- Tap a node on the wall to jump to that move. Nothing can be edited during playback;
  **✕** goes back to the editor with the previous view.
- Hidden layers stay out of playback (e.g. hide *Tactics* to rehearse only the moves).
  The screen stays on while the sequence plays.

## D. Project diary

In the editor the **book** icon in the header opens the **diary**: at the top the overview of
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
   (the share icon in the header). The `.chalknotes.json` file holds everything, photo included.
   **⋯ → Share image** instead makes a PNG with the whole wall, the visible layers and the
   route name. From **⋯** you can also **Duplicate** (same beta, empty diary) or **Delete**.
2. To reopen it: **My projects → + → Import from file** (or **Profile → Import from file**)
   and pick the file. If the project is already on the device you can choose **Keep both**
   (it becomes a copy) or **Replace**.
