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

## What it does today (Beta 4)

- **A project per route or boulder:** name, grade from the right scale, style, and its place:
  a crag, sector or route found by name (crags are suggested as you type), near you or on the
  map (OpenStreetMap and OpenBeta), or a pin you drop yourself. A search field and filters by status, area and crag.
- **Draw on a photo of the wall or on a blank sheet** (blueprint) that you stretch like a rubber
  band when the route goes on, with the rock of the crag as background: granite, gneiss, grey,
  red and yellow limestone, conglomerate, sandstone.
- **Holds for each limb:** left and right, hands and feet, with the type of hold (crimp, sloper,
  pinch, pocket, jams, heel and toe hooks…), matched holds and foot swaps, and a numbered
  sequence drawn automatically. A hold added lower down takes the move of its height.
- **Markers:** clips on the wall; rest, breathe, crux, fall, chain and note on a line beside it that
  sums up the route. Slide a finger along the line to see a few holds of the sequence at a time.
- **Playback:** the sequence lights up move by move, to rehearse it in your head.
- **Diary:** attempts per day, falls linked to the hold where they happened, high point, day notes
  and voice notes.
- **A map of your crags:** Explore opens on a real map with relief, by day and by night, one pin
  per crag; zoomed in, the other mapped crags show as green dots, and one tap starts a project
  there. The tiles you have seen stay available offline.
- **Share a beta as a link:** whoever gets it sees the beta in the browser and plays it move by move,
  with nothing to install, and can save a copy. The beta travels inside the link, without photos or diary.
- **Export and share:** a backup file with photos and sounds, or an image of the beta.
- English, Italian, French and Spanish; light and dark theme; a cover photo or emoji per project;
  a short tour on each screen, three example projects and a "What's new" note at each release.

## Principles

- **Your data stays yours.** No email, no tracking, no ads. Everything lives on the device;
  only what you choose to publish ever leaves it.
- **Built for one hand at the crag.** Big touch targets, controls in the thumb zone, works offline.
- **Open source, funded by its community.** No subscriptions: donations pay the running costs
  (a few hundred euros a year) and the code stays open.

## Roadmap

| Phase | When | What | Status |
| --- | --- | --- | --- |
| 1. Personal notebook | 2026 | Photo and blueprint canvas, holds per limb, layers, local storage, export | ✅ Done |
| 2. Practice and diary | 2026 | Playback, attempts and falls, voice notes, rock backgrounds, crag search, examples and tours | ✅ Done (Beta 1–3) |
| 3. Open up the project | Winter 2026–27 | Open source license (AGPL-3.0, with a commercial license) ✅, contributing guide ✅, a real map of your crags and a pin on the map for any crag ✅ (Beta 4); donation page on Open Collective, registered name, public launch | ⏳ In progress |
| 4. Share without a server | Early 2027 | A link that carries the beta itself (✅ already in); our own crag catalog in static files rebuilt yearly from OpenStreetMap (✅ already in) and OpenBeta; Android app on Google Play and F-Droid | 🔜 Planned |
| 5. Anonymous community and map | From January 2027 | Publish a beta on its route with an app username, no email; a world map of crags with public betas; copy a public beta into your notebook; report button and moderation (✅ first version, for testers). First yearly funding campaign; iPhone app if the campaign covers the store fee | ⏳ In progress |

### Next steps

1. **Community, first version (Phase 5, brought forward).** Testers and friends try it in January
   2027; comments, followers and photos only if they ask for them.
2. **Donations.** Open the ChalkNotes collective on Open Collective, then add a "Support
   ChalkNotes" link in Profile (four languages), a Sponsor button on GitHub and a line here.
   The page shows what a year costs and how much is already covered.
3. **The name.** Register "ChalkNotes" as an EU trademark, so the official app stays recognisable
   ([`TRADEMARKS.md`](./TRADEMARKS.md)).
4. **Public launch.** Open the beta to every climber, with the donation page already live.
5. **OpenBeta in the crag catalog (Phase 4)**, as soon as OpenBeta exports its areas with their ids.
6. **Android (Phase 4).** The same web app packaged with Capacitor, on Google Play and F-Droid.

### Phase 5 in short

- **Username without an account.** The first time you publish, the phone creates a key pair and you
  pick a username. The server keeps only the username, the public key and what you published; the
  private key never leaves the phone, and a recovery code brings your profile to a new one.
- **Every project already has a place:** a crag, sector or route from OpenStreetMap or OpenBeta,
  the phone's position, or a pin dropped on the map; a pin next to a known crag is offered as
  that crag, to avoid duplicates. A published beta lands on that place.
- **What a public beta holds:** username, place, route name, grade, style, the drawing and
  the notes on it. Photos, diary, attempts and voice notes stay private. A public
  beta stays yours: you can export it or delete it at any time, and by publishing you let
  ChalkNotes show it and offer it to partner apps. Others can copy it into their own notebook
  for personal use.
- **The map** is the one already in Explore (MapLibre, free OpenFreeMap tiles): it shows only
  crags, never people or live positions. Next to your own pins and the catalog's crags, a
  Community side shows the crags where others published a beta.
- **Running cost:** the free plan of Cloudflare Workers and D1 (about €60 a year past its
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
npm run community    # the community server on localhost:8787 (see docs/TESTING.md)
npm run dev:lan      # reachable from a phone on the same Wi-Fi (no offline: that needs HTTPS)
npm test             # unit tests (Vitest)
npx playwright install chromium   # first time only
npm run e2e          # end-to-end tests on an iPhone 11 viewport (build + offline)
npm run build        # production build in dist/ (PWA)
npm run icons        # redraw the PNG icons from public/icon.svg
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
- Font: Averia Serif Libre (SIL Open Font License).

## License

ChalkNotes has two licenses:

- **[GNU AGPL-3.0](./LICENSE)** for everyone: use it, study it, change it and share it. If you
  distribute a changed version, or let people use it over a network, its whole source must be
  open under the same license.
- **A commercial license** for a company that wants to build ChalkNotes, or parts of it, into a
  closed product. Ask the author by opening an issue.

The name and the icon are not part of either license ([`TRADEMARKS.md`](./TRADEMARKS.md)): a
changed version published elsewhere needs another name. Fonts and map data have their own terms
([`ASSETS.md`](./ASSETS.md)). Contributions come with the terms in
[`CONTRIBUTING.md`](./CONTRIBUTING.md), so both licenses can cover them.
