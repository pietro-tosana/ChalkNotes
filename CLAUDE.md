# CLAUDE.md — ChalkNotes

The product vision lives in `README.md`. This file holds the architectural rules
agreed for the code. Read both before changing anything.

## Scope

- ChalkNotes is an **open source app funded by donations**: no subscriptions, no ads, no
  tracking, no accounts with email and password, no AI on a server. The roadmap is in
  `README.md`, one phase at a time; build only the phase agreed with the owner.
- Phases 1 (personal notebook) and 2 (practice and diary: playback, attempts, diary, voice notes,
  crag lookup) are done (Beta 1–3). **Phase 3, opening the project, is in progress:** the code
  is under AGPL-3.0-only (`LICENSE`), with a commercial license on request (the author holds all
  the copyright: dual licensing), `CONTRIBUTING.md` (contributor terms that allow both licenses,
  signed off with `-s`), `TRADEMARKS.md` and
  `ASSETS.md`, and Beta 4 brought the real crag map; the donation page (Open Collective), the
  registered name and the public launch come next (README › Next steps). Phase 4 shares
  without a server. **Phase 5, the anonymous community, was brought forward** by the owner (December
  2026): its first version is in (see "Community").
- Still no forum, no morphology filters, no 8a.nu / TheCrag integration, no voice dictation, and
  no comments, followers or rankings: they wait for what the testers ask. The crag lookup is in: the app reads OpenStreetMap
  (Overpass) and OpenBeta directly, read-only.
- Later features (forks, body positions, multi-pitch) are prepared **only in the data
  model**: commented `[F2]` / `[F3]` / `[Brainstorm]` fields in `src/model/types.ts`.
  Do not build UI for them.
- Work on the `dev` branch. Do not push to `main` without explicit permission.

## Roadmap rules (open source, low cost)

These hold for every phase from now on.

- **Runs on free tiers.** Anything outside the app must have a free plan that covers a small
  community or be self-hostable on a small home server: static files on GitHub Pages, GitHub
  Actions, and Cloudflare Workers + D1 for the community (or the same API on a mini PC). No paid
  service is required to build, run or self-host the app. Ask before adding any hosted service.
- **No secrets in the repository.** Keys are repository variables or secrets injected at build
  time (as `FEEDBACK_KEY`); a fork without them still builds and runs, with that feature hidden.
- **Dependencies:** prefer MIT, BSD, ISC, Apache-2.0 or MPL-2.0; ask before adding a GPL/AGPL
  one (it would block the commercial license, which needs code the author can relicense). No analytics, crash reporters or SDKs that
  call home.
- **Local-first stays.** Everything works offline and without the network part. Private data
  (diary, sessions, attempts, falls, day notes, voice notes, profile name and photo) never leaves
  the device except in a file the climber exports.
- **Phase 4, share without a server.** A shared beta travels as a link whose project JSON is
  compressed in the URL fragment (the fragment never reaches a server), without photos; opening
  it goes through `parseProject()` (already in, see "Shared link" in Data rules). The static crag catalog is already in (see Releases): JSON
  tiles of OSM crags rebuilt yearly by GitHub Actions, keeping their ids so `meta.location.refs`
  still match; OpenBeta joins it when it has an export of areas with ids. Android ships through
  Capacitor (Google Play, F-Droid) from the same web build.
- **Phase 5, anonymous community.** No email, password or phone number; how it works is under
  "Community". A public beta stays its author's: by publishing, they grant ChalkNotes a
  non-exclusive license to show it, use it and sublicense it to partners (terms of use), and they can
  export it or delete it at any time. Others may view a public beta, copy it into their own notebook
  and share an image of it with credit, for personal use; bulk download, republishing and commercial
  reuse are not allowed (terms of use, the EU database right, rate limits). The map shows crags only,
  never people or live positions. Every public beta has a report button; moderation is by hand. Store
  no IP addresses beyond what rate limiting needs. Photos (re-encoded without EXIF, in R2) come later.
- **License headers.** Every source file (`.ts`, `.tsx`, `.mjs`, `.css` in `src/`, `server/`, `tests/`,
  `scripts/` and the config files) starts with `// SPDX-License-Identifier: AGPL-3.0-only` (CSS:
  `/* … */`); `src/licenseHeaders.test.ts` checks it. Contributions come with the contributor terms
  of `CONTRIBUTING.md`; the name and icon are under neither license.
- **Attribution:** OSM data is ODbL (credit "© OpenStreetMap contributors" wherever it is shown
  or exported), OpenBeta is CC0.

## Stack (do not swap without discussion)

React 19 + TypeScript (strict) + Vite + Tailwind v4 · Konva/react-konva for the canvas ·
Zustand (+ zundo for undo) · Dexie (IndexedDB) · zod · vite-plugin-pwa · Vitest + Playwright.
No router library: `src/app/router.ts` is a tiny hash router. No UI kit and no font CDN:
UI text uses the system font; the one serif (Averia Serif Libre, also on the posters and the link page) is bundled woff2 in
`src/assets/fonts/` (latin subsets, OFL), precached with the app so it still loads offline.

## Folder layout

```
src/app/        shell (tab bar), hash router, PWA registration
src/model/      types, zod schema, migrations, defaults, pure sequence logic
src/db/         Dexie database and repositories (the only code that touches IndexedDB)
src/store/      zustand stores (document + undo, transient UI state)
src/features/   home/, library/ (My projects + project sheets), explore/, profile/, journal/,
                editor/{canvas,gestures,toolbar,playback,diary}, sheet/ (what wall and diary share), io/, tour/ (first-visit tutorials),
                news/ (the once-per-release "What's new"), shared/ (a beta opened from a link), community/ (publish, public betas, username, rules, moderation)
src/community/  what app and server share (protocol.ts), the device key, the API client, the actions
server/         the community server: api.ts on a D1-shaped database, worker.ts (Cloudflare),
                local.ts (`npm run community`, SQLite), migrations/, deploy.mjs
src/catalog/    crag › sector › route lookup in open catalogs (osm.ts, openbeta.ts, static.ts, catalog.ts)
src/features/map/  the real map (MapLibre): style, lazy view with its sketch fallback, geo helpers
scripts/        build-catalog.ts (the yearly static crag catalog), gen-icons.mjs (`npm run icons`)
src/ui/         small shared components
src/i18n/       UI strings: en.ts (default, reference shape) + fr.ts, es.ts, it.ts; index.ts = t, setLocale
tests/e2e/      Playwright specs (mobile viewport)
```

## Data rules

1. **The JSON document is the source of truth.** The canvas is a projection of it. Never
   use a canvas library's own serialization as the stored format.
2. Every stored/exported `Project` has `schemaVersion`. Any schema change = bump
   `SCHEMA_VERSION` + add a step in `src/model/migrations.ts` + a test. Everything read
   from IndexedDB or from an imported file goes through `parseProject()` (migrate + zod).
3. Coordinates are **normalized** `NPoint {x,y} ∈ [0,1]` relative to the background box.
   `Background.aspectRatio` is fixed at creation.
4. Images and sounds are **never** inside the project document: photos (wall and cover) are Blobs
   in the Dexie `images` table, referenced by `imageId`; voice notes are Blobs in the `audio` table,
   referenced by `audioId`. Only the export file embeds them (base64, under `assets`).
   `src/model/media.ts` lists what a project points at (`mediaOf`, `mediaOfRaw` for GC) and
   `images.collectGarbage()` drops photos and sounds no project uses.
5. Photo adjustments (grayscale/contrast/brightness) are non-destructive parameters.
6. The move sequence and the per-limb arrows are **derived** (`src/model/sequence.ts`),
   never stored.
7. Sessions and attempts (v3) live in `Project.sessions`, one session per local day
   (`src/model/log.ts`). A day can hold only a diary note (`setDayNote`, attempts empty). A fall points at the hold (`fellAtNodeId`); its move number is
   derived from the node, `fellAtMove` is only the fallback if the node is deleted.
8. Transient UI state (viewport, selection, armed tool) is not part of the document.
9. Grades are picked from the scale of the style (`src/model/grades.ts`: French for lead,
   Fontainebleau for boulder); older free-text grades are kept. `meta.area` (v4) and `meta.crag`
   are tags that group projects (filters, Explore); `meta.sector` is free text.
10. IDs come from `crypto.randomUUID()` (with the fallback in `src/model/id.ts`) and never change.
11. `BetaNode.match` (v8): a matched hold. The other hand joins the same hold at move
    `match` (always > `move`). On a foot (v16) it is a foot swap: the other foot takes the hold over
    (`partnerOf`). The node is then in two moves of the sequence and in both limbs'
    paths (`movesOf`, `limbStops` in `src/model/sequence.ts`); `compactMoves` remaps it too; turning a
    hand into a foot or back drops it.
    **Automatic numbering** (`beta.numbering` 'auto', the default) keeps the moves 1, 2, 3… by itself:
    the climber never renumbers the moves after an edit, and the markers follow the move they are on.
    - A new node opens the next move, unless it was forgotten (`moveForNode`): clearly lower (one grid
      cell) than its limb's last stop, or left behind by the hands (the other hand clearly higher three
      times; four hand moves since both hands were above a foot). Then it is inserted at the move of its
      height, a foot once both hands are above it, and `insertMove` shifts the rest. The thresholds
      keep a route drawn in order numbered in order: check them before changing them.
    - A new marker takes the move of its height the same way (`moveForMarker`: after the last move
      while it is within where the climber is now, else the last move before the hands pass it).
    - The move stepper of the item sheet makes the hold a move of its own at that number
      (`reorderMove`); the ones in between shift. Hand and foot together are the "Same move" switch
      beside it (`companyOf`, `toggleTogether`), not a toolbar tool. Turning a match on inserts its move.
    - A node dragged out of its place (past its own limb's stops, or 3 moves away) and a marker dragged
      to the height of another move take the new number on drop, in the same undo step (`settleNode`,
      `settleMarker`). A small correction changes nothing.
    'manual' (tools › Layers) leaves the numbers as they are typed; new nodes still get a proposal.
12. `background.blueprint.sides` (v6) turns on the drawn sides of the route (rock edges, cracks,
    ground line). They are derived from the project id (`src/features/editor/canvas/routeSides.ts`,
    in grid cells from the bottom, so extending the sheet keeps them), never stored.
13. `meta.location` (v7) links a project to crag catalogs: `refs` = the picked record then its
    parents, nearest first, each `{source, id, kind, name}` (OSM `node/123`, OpenBeta uuid), plus
    the crag's coordinates (`coordsFrom` 'catalog', 'device' when the climber saved the phone's
    position because nothing was listed, or 'map' (v15) for a pin placed on the map). The text fields (name, area, crag, sector) stay what is
    shown and filtered on; a pick only fills them (`pickFields`). [Phase 4-5] the static catalog
    keeps the OSM/OpenBeta ids of what it imports, so these refs map onto it; a published project
    whose first ref is not a route becomes a user-added route under that crag.
14. `limbColors` (v9) are the route's own side colours, names from `LIMB_PALETTE` (never hex), the
    two always different; missing = the device defaults. v9 also added the 'crux' marker (a key).
15. v10 added the 'anchor' tactical marker: the chain (lower-off) at the top of the route.
16. v11: `meta.cover` is the project's picture: `{kind:'photo', imageId, width, height}` (its own small
    photo, long side ≤ `COVER_SIDE`) or `{kind:'emoji', emoji}`; missing = the drawing of the wall
    (`ProjectPicture` in `library/Cover.tsx`; the library skips drawing thumbs for covered projects).
    It is changed only from ⋯ → Change preview (`CoverSheet`); the project form keeps it as it is.
    `sessions[].voiceNotes` are the voice notes of a diary day (`addVoiceNote`, `deleteVoiceNote` in
    `log.ts`); a day with only voice notes is kept (`isEmptyDay`). An import whose file lacks a cover
    photo or a sound drops just that item (`mediaMissing`).
17. `background.blueprint.rock` (v12, optional, `ROCK_KINDS`): the rock of the route, picked by hand in
    tools › Background. It tints the paper (`ROCK_PAPER` in `editor/canvas/palette.ts`, light and night,
    so the halos follow) and adds a faint vector texture under the grid (`rockTexture.ts`: granite
    speckles, gneiss bands, limestone cracks; the red limestone is Siurana's orange-red with small
    pockets, the yellow is Céüse with broad soft blue-grey bands slanting from upper left to lower right, with fine striations (`pal.streak`, like Biographie); conglomerate (v13)
    has outlined pebbles and a few holes; sandy blotches on boulders), drawn at ~10% opacity
    (`pal.textureOpacity`, streaks a little more). The texture is derived from the project id in tiles of cells from the
    bottom-left, never stored; only on the blueprint (`rockOf`). The export sheet can leave it out
    of the shared image (a switch, on by default, not remembered).

18. v14 added the jams as hold types: 'finger-jam' and 'fist-jam' for hands (next to 'crack', now named
    "Hand jam"), 'foot-jam' and 'knee-bar' for feet (the knee bar is the leg of that side).
19. The example projects (`src/model/samples.ts`, the owner's own versions, keyed `burden`, `cobra`,
    `kosterlitz`): Burden of Dreams (boulder 9A, boulders sheet), Kosterlitz (boulder 6B, Valle Orco ·
    Sergent, granite sheet, his real diary from 2020 to the send in 2025) and Cobra Crack (route 8c,
    granite sheet, every jam, 🐍 cover, made-up beta with a note saying so). No example ships a photo
    for now, so they are all on the blueprint; a sample's `photo` plus its file in `PHOTO_URLS`
    (`src/assets/samples/`, precached) puts one back.
    They are ordinary projects built fresh with new IDs, notes in the UI language. At every start
    `seedSamplesOnce()` (`src/db/samples.ts`, before the first render) adds the ones this device has
    not had yet (`offered` keys in `chalknotes:onboarding`), whatever is in the library: an empty
    library gets Burden of Dreams first, a library with projects gets them at the bottom. Photos go
    to `images` (one that cannot be loaded leaves its sample on the blueprint; a device that already
    stored the old Burden of Dreams or Kosterlitz photo keeps it). A device from Beta 2
    (only `samples: true`) gets the ones it does not hold by name. Profile › Help adds them all again.
20. v17: a fall has several reasons, `Attempt.reasons` (the listed ones, `FALL_REASONS`) plus
    `Attempt.ownReasons` (the climber's own words, at most `OWN_REASON_MAX` characters); it replaced the
    single `reason`. The own reasons offered next time are derived from the attempts of every project
    (`ownReasonsOf`, most used first, capitals ignored), never stored as a list, so a typo goes away with
    its last use. 'other' is a reason left unnamed: writing one takes its place (`addOwnReason`).
21. **Shared link** (`src/features/io/betaLink.ts`, route `#/b/<data>`): name, grade, style, place, sheet and
    the holds, markers and notes of the visible layers, in a short JSON of its own, deflated
    (CompressionStream) and base64url. It leaves out the diary, photos, voice notes, hidden layers, IDs and any
    position that is not a catalog's. The code lists (`HOLD_CODES`, `MARKER_CODES`) only grow at the end, so old
    links keep opening; a new hold or marker type goes there too (a test checks it), any other change is a new `FORMAT`. A link is
    untrusted input: sizes are capped, then zod and `parseProject()`. Opening one stores nothing;
    saving makes a project with new IDs, and `uiState` (`shared:<data>`) remembers which.
22. `Project.origin` (v18): a copy saved from the community keeps `{betaId, author, at}`. The author's
    name is dropped when that profile no longer exists (`forgetGoneAuthors`), the copy stays.

## Community

- **On or off.** `COMMUNITY_URL` is injected at build time (`COMMUNITY_ON`); without it (a fork, a
  plain `npm run dev`) nothing of the community is shown and the app is the personal notebook alone.
- **Who you are.** A username (chosen the first time you publish or say thanks), an ECDSA P-256 key made
  on the device and not extractable (`src/community/keys.ts`), and a 16-character recovery code. Every
  write is signed over method, path, time and body. The code brings the profile to another phone with
  a key of its own; the server holds only its hash. None of this goes into the export file.
- **What goes public** is exactly what a shared link carries (`betaLink.ts`): the drawing and every
  note on it (holds, pencil, clips, rests, crux, falls) of the visible layers, name, grade, style, place.
  Never the diary, attempts, photos, voice notes or the profile name and photo; the publish sheet
  lists both sides. The server decodes the payload with the app's own code and reads the name, grade and
  place from it. Changes stay on the phone until the climber taps Update.
- **Place.** A linked crag gives the key (`osm:node/1`); otherwise a pin the climber has seen and
  accepted. Pins within about 300 m, or a mapped crag of the same name there, are one place.
- **Limits:** 10 new betas a day per profile, one thanks per beta, a `WRITES` rate limit by address
  (Cloudflare's, never stored). Two different reporters hide a beta until a moderator looks.
- **Moderation** (`#/community/moderation`) is for the profiles in `COMMUNITY_MODERATORS`: restore,
  remove, block, and a switch that pauses all publishing.
- **Deleting** a profile deletes its betas, thanks and keys at once. A new column holding something about a
  person goes into the export (`/v1/me/export`), the deletion and the privacy table of `RulesText`.
- A change of the database is a new file in `server/migrations/`, never an edit of an old one. The API
  must keep serving installed apps that have not updated yet.

## UX rules (crag ergonomics)

- Mobile-first, one hand. Controls are compact, but every interactive target is **≥ 44×44 px**
  (`min-h-11 min-w-11`, Apple's minimum): smaller visuals get a padded touch area.
- Primary actions live in the **bottom thumb zone**, and respect `env(safe-area-inset-bottom)`.
- No nested menus: at most one bottom sheet deep (a sheet may replace another, e.g. ⋯ → Edit details).
- The item sheet (a hold or a marker) saves every choice as it is made; its footer is a wide "Done"
  (primary) that closes it, with a smaller Delete beside it.
- Main screens: bottom tab bar Home · My projects · Explore · Profile (hidden in the editor).
  Per-project actions (diary, edit details, change preview, publish, share link, share image, export backup, duplicate,
  delete) live in the ⋯ menu
  of the project card; importing a backup lives in the + of My projects and of Home (the same
  add sheet: new project, import or open a link) and in Profile. Home: the "Continue" card opens the wall or
  the diary in one tap, and a floating + opens that add sheet. My projects has a search field (`matchesQuery`) above the filters.
- Editor: one slim bottom row (4 limbs, tools switch) with every marker in a strip
  above it that scrolls sideways (symbol and name; the wall shows only the symbol); the tools switch
  opens Layers, Background, Colours (the route's side colours) and Hide. The bar can be folded to a
  floating "Show tools" button (preference in `uiState`); a selection always shows it. A small
  button at the top right, in the same spot on the wall and in the diary, turns to the other side and
  names only that one; both share the header (`src/features/sheet/Sheet.tsx`). Play, Fit, the
  eye and Full screen float on the wall: the eye (`uiStore.drawingsHidden`, transient) hides every
  hold, arrow and marker to look at the photo, drops the armed tool and the selection, and comes back
  when a tool is armed. Playback and the attempt log always show the drawing. Full screen
  (`uiStore.fullscreen`, transient) hides the header and every bar to just look at the wall (the
  browser's own full screen too where it exists): pinch and pan still work, a tap anywhere only
  brings the bars back, and the canvas moves its view so the wall stays still when the header goes.
- Explore has two sides, Community and Mine (Mine alone without the community). Community: the map of
  crags with public betas (rust rings with their number), the latest ones and the list of crags; a
  crag (`#/crag/<key>`) lists its betas by route, the most thanked first; a beta (`#/c/<id>`) is the
  read-only canvas with Play, thanks, report (⋯) and "Save to my notebook" in the thumb zone.
  Publishing starts from ⋯ of the project card; the username is asked only then.
  Mine opens with a real map (`src/features/explore/ProjectMap.tsx` on `src/features/map/`):
  MapLibre (BSD), lazy-loaded, with OpenFreeMap vector tiles and the AWS Terrain Tiles relief
  (both free, no key), styled in the Rifugio palette by day and night (`mapStyle.ts`, no satellite).
  One rust pin per crag with its number of projects, from `meta.location`, grouped when close; a
  pin opens that crag's projects. Buttons bottom right: zoom + and − (`ZoomButtons`, one thumb), my
  position (only moves the view), show all, full screen. The service worker caches the tiles that were seen, so they work offline;
  without WebGL or a first load the old SVG map (`SketchMap.tsx`) is shown. OSM credit stays in
  the folded attribution. Zoomed in (z8, `CRAGS_MIN_ZOOM`), the static catalog's other crags are
  green dots (`map/useCatalogCrags.ts`; `otherCrags` leaves out each project's own crag and any
  crag within 250 m of a pin); a dot opens a card whose "New project here" opens the create sheet
  with `place` (Where already filled). No live source is asked from Explore.
- The project form starts with "Where": find a crag/route by name, near the phone or on the map.
  On the map (`library/PlaceMap.tsx`) the climber moves the map under a fixed cross and taps
  "Place here" (+ and − and my position bottom right); the catalog's crags are green dots from zoom 8 (static catalog, or "Search this
  area" on the live sources), a dot opens like a search result, and a pin within 300 m of a
  mapped crag asks "Is it …?" (`nearestPlace`) before it is kept as `mapLocation`. Links out:
  the phone's maps app in satellite view to check the spot, OpenClimbing to add a missing crag to
  OSM. No links to closed catalogs (theCrag, UKClimbing, falesia.it): their data is not open.
  The finder
  replaces the form inside the same sheet (crag → sectors → routes, "Use this place" at any level)
  and shows the ODbL/CC0 attribution. While the climber types, crags of the static catalog are
  suggested under the field (`suggestCrags`: the local file only, never a live server) and open
  like a result. Searches of the live sources run only on submit (Overpass is a shared server),
  one request at a time; a source that fails leaves the other's results, and the alert shows the
  technical reason on a second line. Crags are searched by name worldwide, routes by name only
  around a known position (otherwise by opening their crag). An opened place with `FILTER_FROM`
  entries or more has its own search field (`filterInside`): its sectors and routes, and the routes
  inside its sectors. Once a crag is linked, the name field of the form lists its routes
  (`RouteOptions`, our catalog only), all of them before a letter is typed; picking one links the
  route, typing another name goes back to the crag's link, and a name not in the list is kept as
  typed. Offline, the climber types the fields.
  The public Overpass servers are for light use only: crags and routes come from our static catalog
  first (`src/catalog/static.ts`), Overpass only when it is missing and for a crag that has no
  routes in it (`lookInside`). Few Italian crags have routes in OSM (about one in five, December
  2026): typing the name by hand must always stay easy.
  OSM crags are `climbing=area|crag|boulder` plus named `sport=climbing` cliffs/rocks.
- A shared link opens `SharedScreen` (`src/features/shared/`), often someone's first sight of the app: the
  editor's canvas read-only (`uiStore.viewing`), Play and "Save to my notebook" in the thumb zone, no tour,
  no examples and no storage request until it is saved; without a chosen language it follows the
  browser's. On iPhone a link opens in Safari, never in the Home Screen app, whose storage is separate: + ›
  Open a link takes a pasted one.
- High contrast: solid backgrounds behind controls, no thin grey text on grey.
- Number steppers (`src/ui/Stepper.tsx`): a tap is one step; holding − or + keeps stepping, faster
  the longer it is held, and stops at the ends of the range. A held press is one undo step.
- Limb coding uses color **and** shape: left = blue (`limb-l`), right = orange (`limb-r`); hands = filled circle,
  feet = thick-outlined square, smaller than the hands. A node with a hold type is drawn as its hold symbol
  (`src/ui/holdGlyphs.tsx`, thick line = the edge you hold) in the side's color, and the circle/square
  shape moves to its move-number tag. A 'generic' node is the plain circle or square. A foot swap is
  split like a matched hold, and its tag is two outlined squares, each foot's move in its own. Feet use their own
  simpler, smaller set (`FOOT_GLYPHS`: dots and short lines). Sidepull and gaston are one symbol
  (a vertical edge) mirrored by hand (`glyphFor`). A matched hold is split in half, left side's colour on
  the left, and its tag is a pill with each hand's move in that hand's colour.
  The side colours are a device preference (Profile › Settings, `src/store/prefs.ts`), and a route
  can have its own (`Project.limbColors`, v9, set in tools › Colours, "Use the default colours"
  removes them): the canvas reads them from `canvasPalette(…, project.limbColors)`, CSS reads
  `--color-limb-l/r` (the editor root overrides them for the route), and the two sides can never
  share a colour.
- Zoomed out, holds shrink with the wall (`nodeFactor`, down to 32%) and clips less (`markerFactor`,
  down to 75%; a badge is smaller than a hand); move numbers never drop under 8 px on screen, and hit areas stay ≥ 44 px. On the
  blueprint sheet holds and markers are drawn 20% bigger (`itemBoost`, editor and PNG export alike).
- Only the clips are markers on the wall (a small badge on a stem, `ItemsLayers`): every other marker
  is on the **route line** (`onLine` in `src/model/section.ts`), a column `LINE.width` px wide left of
  the wall (`RouteLine.tsx`; `LineDrawing.tsx` draws it, also in the shared image and the diary
  picture, not in the library previews). It stays put at any zoom and follows the wall up and down:
  each badge is at its marker's height, moved only not to cover its neighbours (`lineLayout.ts`), with
  a tick at the true height; dots are the hand moves, and every clip is a white cross with a dark
  edge. `pos` is stored as always (no schema change); on the line only `y` counts. The selected one
  shows a dashed line at its height and a ring on the holds of its move (`HeightGuide`). The eye hides the line too.
- Sliding a finger along the route line shows one **section** at a time (`uiStore.section`,
  `sectionAt`: three hand moves and the feet between them, `SECTION_HANDS`): the rest of the drawing
  fades and the bottom bar shows its moves and notes, with ‹ › and ✕ in the thumb zone (a traverse,
  where heights are alike, is gone through with those). A tap on an empty spot of the wall, arming a tool or
  selecting an item goes back to the whole route. In playback the line goes to that move instead.
- Markers are drawn as symbols, never words: a round badge with the
  marker's glyph (`src/ui/markerGlyphs.tsx`: a quickdraw for a clip, pause bars, wind,
  two bolts chained to a ring for the anchor (chain), an arrow down for a fall, key for the crux, pencil). The fall badge is red; the crux badge is signal
  yellow with dark ink, a bit bigger and with a heavier ring, and no other badge is yellow; rest is
  sage green, breathing pale blue, the anchor an inverted ink badge, clip and note plain paper. With two falls or more,
  the highest (latest move, then higher on the wall: `highPointFallId`, derived) is the high point and
  shows a flag instead of the arrow. The toolbar strip uses the same glyphs in the same badge.
  Pinch and crack are a pair: pinch = the hold between two sides squeezed by arrows from outside,
  crack = an empty gap between two walls pushed apart by arrows from inside.
- Profile › Settings holds every personal option: theme (`themeMode`: automatic = the phone's light or
  dark setting, the default and followed live, or light / dark by hand; `theme` is the derived one on
  screen, `data-theme` on <html>, CSS variables in `index.css`, set before the first paint by the small
  script in `index.html`), language, arrows between moves (off by default), hand colours. In dark mode the wall is a night
  blueprint and the hand colours are lifted (`canvasPalette` in `editor/canvas/palette.ts`, passed
  as `pal` to the canvas layers); the shared PNG export is always the light sheet.
  These are device
  preferences in localStorage (`chalknotes:prefs`), never part of a project or of the export;
  each library preview keeps the theme, colours and arrows it was drawn with (`drawingLook`) and is
  redrawn when they change.
- Look: "Rifugio", a rustic but modern diary (`src/index.css`). Warm paper page (`page`, faint grain),
  light cards (`card` utility: `panel`, 1px `line`, rounded), dark warm ink (`fg`), forest green for
  actions and the active state (`accent`, `accent-soft`), rust for progress, falls and the crux
  (`rust`, `rust-soft`) in the UI; on the wall the fall badge is red and the crux badge yellow. The system font for everything you read or tap; the serif (`font-serif`)
  only for titles, big figures and, in italic, the climber's own notes. No handwriting fonts, no
  all-caps labels.
- No double-tap gestures (they delay tap-to-place).
- First visit of each tab, of the editor and of the diary shows a short tour (`src/features/tour/`):
  the screen is dimmed except for one control (`data-tour="…"`), a card in the thumb zone (at the top
  when the control is low) explains it, "Next" goes step by step and "Skip all" ends it. Steps whose
  control is missing are left out. What was seen and whether the examples were offered are device
  state in localStorage (`chalknotes:onboarding`, `src/store/onboarding.ts`), never in a project;
  Profile › Help shows the tours again. E2E specs start as a returning user
  (`tests/e2e/returning-user.json`); `first-run.spec.ts` starts from nothing.
- "What's new" (`src/features/news/WhatsNew.tsx`, strings under `news`): a sheet shown once per
  release on a device that knew an earlier one, after the tour of the screen, never on a new
  device. `LATEST_NEWS` in `onboarding.ts` names it and `news` in `chalknotes:onboarding` keeps the
  last one closed. A new release's news = new text + a new id (also in `returning-user.json`).

## Canvas gesture rules

- 2 pointers → pinch/pan always wins and cancels any pending tap or node drag (the dragged
  node goes back to where it was).
- 1 pointer: a move over 8 px of screen distance is a pan, otherwise it is a tap, which
  fires on pointer **up**.
- 1 pointer that goes down on the **selected** editable node or marker and moves drags it
  (`selectedHit`). An unselected item under the finger pans like an empty spot: tap it first.
  The drag is relative and one drag is one undo step.
- 1 pointer that goes down within 32 px of an extendable blueprint edge and moves mostly outwards
  stretches the sheet like a rubber band; releasing after 72 px adds a strip (`extendSheet`)
  and the view is moved so the existing drawing stays still. Pushing an edge mostly inwards in the
  same way takes one strip away (`shrinkSheet`), never under the size of a new sheet and only if no
  hold or marker is on that strip (the strip turns red and stays). Other directions pan.
- Node hit areas are ≥ 44 px on screen at any zoom (size = base / scale).
- During a gesture, write the Konva stage transform directly. Commit to the store only on
  gesture end.
- The gesture state machine is pure (`gestureMachine.ts`) and unit-tested.
- Wall and diary are the two sides of one sheet: going from one to the other turns it over
  (`src/app/flip.ts`, View Transitions, under a second; `flipTo(side, go)` waits for the new screen's
  `sideShown`). Only the element marked `data-sheet` turns; the header and the turn button stay still. Without that API or with reduced motion the screen just changes. Opening the diary from
  Home or My projects does not turn anything.
- Playback is a mode of the editor (`uiStore.playback`): the steps come from
  `src/model/playback.ts` (derived from the sequence, following the visible layers), nothing
  can be edited, the notes of the crux layer are read with their move, a tap on an item jumps to its step, and the view glides only when the
  current step leaves the screen (`followRect`).
- The route line has its own gestures (`RouteLine.tsx`), apart from the wall's: a tap selects a marker
  (or places the armed one at that height), a slide goes through the sections, the selected marker is
  dragged up and down. While a wall gesture runs it follows through `RouteLineHandle.follow`.
- Attempt logging is another read-only mode (`uiStore.diary`, route `#/p/<id>?log`): a tap
  edits nothing, except in the 'pick' step where a tap on a node chooses the hold of a fall.
  The reasons of a fall (`editor/diary/ReasonPicker.tsx`, shared with the diary page) are toggles all
  in sight, not a drop-down: one tap each, several at once. "Other" opens the field for a new one.
- The diary is its own page (`src/features/journal/`, route `#/p/<id>/diary`): route overview
  and one page per day (day note + voice notes + attempts). Voice notes (`src/features/voice/`)
  use MediaRecorder, MP4/AAC first (plays on every phone) else WebM/Opus, 64 kb/s, at most 3 min;
  the duration is measured, the recording is saved (not lost) when the page is hidden, and the
  sound's object URL is made before the tap so iOS plays it inside the gesture. The log writes to today unless the climber picks an
  earlier day in its bar (`uiStore.diaryDay`, `atDay`), and the diary moves an attempt to another
  day (`moveAttempt`). Tapping the heading of a day changes the date of the whole day (`DaySheet`, `moveDay`:
  only on its button, and a day that already has a page is joined, after saying so); tapping an attempt
  opens its details in place: date, fell or sent, move (`fallAtMove`), reasons, note. Dates are native date inputs that stop at today (`src/ui/DayField.tsx`). It edits the stored project through
  `projects.mutate()`, so the editor flushes its autosave before opening it.

## Persistence

- Autosave is debounced (~400 ms) and flushed on `visibilitychange`/`pagehide`.
- Updates use the `prompt` service worker: never applied by themselves. The installed app is resumed,
  not reloaded, so it looks for a new release when it comes back to the foreground (at most once a
  minute) and hourly while open (`src/app/swUpdates.ts`); the prompt then offers "Update".
- Call `navigator.storage.persist()` at startup. iOS can evict data of sites that are not
  installed, so the user-facing backup is the JSON export.
- Photos are downscaled to 2048 px on the long side at import, with EXIF orientation
  applied (iOS canvas memory limits).
- The profile name and photo (Profile card) are device data in `uiState` (`profile:name`,
  `profile:photo`: the centred square of the picked photo, `AVATAR_SIDE` px JPEG; a tap on it shows it alone on black, full screen; Change and Remove are links under it in the card), never part of a
  project or of the export; the media garbage collection does not touch them.

## Releases

- `main` is the beta for testers, served at the site root; `dev` is the preview under `/dev/`
  (`.github/workflows/deploy.yml` builds both on every push to either). `APP_CHANNEL` (`beta` /
  `preview`) names the build, `PAGES_ROOT=1` keeps the root service worker off `/dev/`.
- The static crag catalog (`scripts/build-catalog.ts`, one Overpass query per 45° cell of the world for the
  crags and one per 90° cell for the routes, one at a time) is
  rebuilt by the same workflow when the kept one is a year old (`CATALOG_MAX_AGE_DAYS`, its `built`
  date; crags change slowly), or by a manual run with "rebuild_catalog", and reused otherwise. It is
  kept as the `crag-catalog.zip` asset of the `crag-catalog` pre-release (the workflow has
  `contents: write` for that alone): artifacts of a public repository expire after 90 days. The public Overpass servers are often busy: the daily schedule and a
  manual run keep trying for up to 4 h (`CATALOG_BUDGET_MIN`), a push for 10 min; the build also
  tries VK Maps' public instance (build only, never the app). Each cell is saved as it arrives
  (`CATALOG_CELLS_DIR`, the `crag-catalog-cells` artifact) and reused for a week, so a run that
  stops is picked up by the next. A failed build keeps the last catalog. It is copied to
  `catalog/` next to both builds (`index.json`, `names.json`, one file per z6 tile, the routes in
  one file per z8 tile under `routes/`, read only when a crag is opened: about 1 MB compressed for
  the whole world). The place tiles keep their shape: the beta and the preview read the same files. Without it
  (a fork, a local build) the app falls back to live Overpass.
- The preview uses its own database (`chalknotes-dev`, `src/db/database.ts`): same origin, separate data.
- The community server goes out first in the same workflow (`community` job, `server/deploy.mjs`): `main` →
  `beta`, `dev` → `preview`, each with its own D1 database in the EU. It needs the secrets
  `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID`; without them the apps are built without the
  community, and a failed server deploy leaves the site as it was. Variables: `COMMUNITY_CONTACT` (who
  answers for the data, on the privacy page; else `FEEDBACK_TO`), `COMMUNITY_MODERATORS` (usernames).
- `package.json` `version` is the release (`1.0.0-beta.1` = "Beta 1", `src/app/release.ts`), shown in
  Profile with the build id. Profile › Send feedback is a form (`profile/FeedbackSheet.tsx`) posted
  to Web3Forms with the access key `FEEDBACK_KEY` (repository variable, injected at build time),
  with version and device; it gives up after 15 s. `FEEDBACK_TO` (the owner's address) powers the
  mailto path for screenshots and failures; with no key, Send opens that mail. Neither = no section.

## Gotchas

- Tailwind v4 theme color names become utilities: never name a color after an existing
  utility keyword (`left` would turn `text-left` into a color). Use prefixed names (`limb-l`).
- A service worker needs HTTPS (or localhost). Over plain-HTTP LAN the app runs without
  offline support and without `crypto.randomUUID` (hence `newId()`).

## Quality gates

Before every commit: `npm run typecheck && npm test && npm run build`. Run
`npm run e2e` when the UI changes.

## Language

- Everything in the repo is English: code, comments, commit messages, docs for developers,
  routes, file names, version text. The UI defaults to English.
- UI strings live only in `src/i18n/`. `en.ts` is the reference shape (`Strings`); `fr.ts`,
  `es.ts`, `it.ts` must match it (TypeScript and `i18n.test.ts` enforce it). A new string is
  added to all four, with the climbing jargon of each language (e.g. clip: Rinvio / Dégaine /
  Chapaje; pumped: Ghisa / Bouteilles / Bombeo; attempts: Tentativi / Essais / Pegues).
- Read `t.x` at render or call time, never copy a string into a module-level constant: `t` is
  a live binding that `setLocale` swaps (the app remounts on a language change).
- Dates use `dateLocale()`. The language is a device preference in localStorage
  (`chalknotes:locale`), chosen in Profile › Settings from a native select, never part of a project
  or of the export.
- E2E tests run in English (the default).
