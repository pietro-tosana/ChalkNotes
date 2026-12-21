# ChalkNotes

> A digital notebook for climbers: break down, see, memorise and share the moves of your projects.

**Try it:** [beta for testers](https://pietro-tosana.github.io/ChalkNotes/) · [preview of the next version](https://pietro-tosana.github.io/ChalkNotes/dev/)
Works in the browser and installs as an app (PWA). Your projects stay on your phone and work offline at the crag.

---

## Why

There are plenty of apps to find a crag or log the grades you sent. None helps with what
happens before the send: **studying the beta**. Climbers working a hard boulder or the crux of a
route still use paper notebooks or scribble on screenshots. ChalkNotes turns that notebook into
an interactive drawing: every hold, foot, clip, rest and fall, move by move, in layers you can
switch on and off.

## What it does today (Beta 3)

- **A project per route or boulder:** name, grade from the right scale, style, crag and sector,
  found by name or near you in OpenStreetMap and OpenBeta.
- **Draw on a photo of the wall or on a blank sheet** (blueprint), with the rock of the crag as
  background: granite, gneiss, grey, red and yellow limestone, conglomerate, sandstone.
- **Holds for each limb:** left and right, hands and feet, with the type of hold (crimp, sloper,
  pinch, pocket, jams…), matched holds and a numbered sequence drawn automatically.
- **Markers on the wall:** clip, rest, breathe, crux, fall, chain, note.
- **Playback:** the sequence lights up move by move, to rehearse it in your head.
- **Diary:** attempts per day, falls linked to the hold where they happened, day notes and voice notes.
- **Export and share:** a backup file with photos and sounds, or an image of the beta.
- English, Italian, French and Spanish; light and dark theme; a short tour on each screen and
  three example projects for the first visit.

## Principles

- **Your data stays yours.** No account, no tracking, no ads. Everything lives on the device;
  only what you choose to publish will ever leave it.
- **Built for one hand at the crag.** Big touch targets, controls in the thumb zone, works offline.
- **Open source, funded by its community.** No subscriptions: donations pay the running costs
  (a few hundred euros a year) and the code stays open.

## Roadmap

| Phase | When | What | Status |
| --- | --- | --- | --- |
| 1. Personal notebook | 2026 | Photo and blueprint canvas, holds per limb, layers, local storage, export | ✅ Done |
| 2. Practice and diary | 2026 | Playback, attempts and falls, voice notes, rock backgrounds, crag search, examples and tours | ✅ Done (Beta 1–3) |
| 3. Open up the project | Winter 2026–27 | Open source license (MPL-2.0 ✅), contributing guide ✅, a real zoomable map of your crags and a pin on the map for any crag ✅, donation page on Open Collective, registered name | ⏳ In progress |
| 4. Share without a server | Early 2027 | A link that carries the beta itself; our own crag catalog in static files rebuilt yearly from OpenStreetMap (✅ already in) and OpenBeta; Android app on Google Play and F-Droid | 🔜 Planned |
| 5. Anonymous community and map | Spring 2027 | Publish a beta on its route with an app username, no email; place a new crag on the map; a world map of crags with public betas; copy a public beta into your notebook; report button and moderation. First yearly funding campaign; iPhone app if the campaign covers the store fee | 🔜 Planned |

### Phase 5 in short

- **Username without an account.** On first publish the phone creates a key pair and you pick a
  username. The server keeps only the username and the public key; the private key never leaves
  the phone and goes into your backup file and a recovery code.
- **Every project gets a place:** a crag, sector or route from OpenStreetMap or OpenBeta, the
  phone's position, or a pin you drop on the map. A new pin next to an existing crag is offered
  as that crag, to avoid duplicates.
- **What a public beta holds:** username, place, route name, grade, style, the drawing and an
  optional photo without its EXIF data. Diary, attempts and voice notes stay private. Public
  betas are shared under CC BY-SA 4.0.
- **The map** uses MapLibre with free OpenFreeMap tiles and shows only crags, never people.
- **Running cost:** the free plan of Cloudflare Workers, D1 and R2 (about €60 a year past its
  limits), or a small server at home.

### Ideas for later (not planned)

Copies of a beta that keep track of the original, body positions (drop knee, flag, heel and toe
hooks across moves), multi-pitch routes, weather and conditions per session, a heatmap of falls,
two betas side by side, a short video clip on a move, import of an 8a.nu tick list.

### Not on the roadmap

Subscriptions, ads, accounts with email and password, AI on a server. They would raise costs and
ask for data the notebook does not need.

---

## Development

Requires Node 22+.

```bash
npm install
npm run dev          # http://localhost:5173
npm run dev:lan      # reachable from a phone on the same Wi-Fi (no offline: that needs HTTPS)
npm test             # unit tests (Vitest)
npx playwright install chromium   # first time only
npm run e2e          # end-to-end tests on an iPhone 11 viewport (build + offline)
npm run build        # production build in dist/ (PWA)
```

- How to try it on a PC and an iPhone, and how a beta is released: [`docs/TESTING.md`](./docs/TESTING.md).
- Architecture and coding rules: [`CLAUDE.md`](./CLAUDE.md).
- How to contribute (branch from `dev`, sign off commits): [`CONTRIBUTING.md`](./CONTRIBUTING.md).

Stack: React, TypeScript, Vite, Tailwind, Konva for the canvas, Zustand, Dexie (IndexedDB), zod.

## Data and credits

- Crags and routes: © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors (ODbL)
  and [OpenBeta](https://openbeta.io) (CC0).
- Map: [OpenFreeMap](https://openfreemap.org) tiles from OpenStreetMap data, relief from the
  [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/) open dataset, drawn with
  [MapLibre GL JS](https://maplibre.org) (BSD-3-Clause).
- Font: Source Serif 4 (SIL Open Font License).

## License

The code is under the [Mozilla Public License 2.0](./LICENSE): use it, study it, change it and
share it; if you distribute a changed version, the files you changed stay open under MPL-2.0.
The name and the icon are not part of the license ([`TRADEMARKS.md`](./TRADEMARKS.md)): a changed
version published elsewhere needs another name. Fonts have their own terms
([`ASSETS.md`](./ASSETS.md)).
