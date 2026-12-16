# Contributing to ChalkNotes

Thank you for helping. ChalkNotes is a small open source project kept alive by climbers in their
free time, so the rules are few and short.

## Before you start

- **Read [`README.md`](./README.md)** for what the app is and the roadmap, and
  **[`CLAUDE.md`](./CLAUDE.md)** for the architecture and the coding rules. Both apply to every change.
- **Open an issue first** for anything bigger than a bug fix, so we can agree on it before you
  spend time. Work outside the current phase of the roadmap is unlikely to be merged.
- Be kind: the project follows the [Code of Conduct](./CODE_OF_CONDUCT.md).

## Set up

```bash
npm install
npm run dev          # http://localhost:5173
```

[`docs/TESTING.md`](./docs/TESTING.md) explains how to try the app on a phone.

## Make a change

1. Fork the repository and branch from **`dev`** (never from `main`, which is the testers' beta).
2. Keep the change focused: one fix or one feature per pull request.
3. Follow the rules in `CLAUDE.md`, in particular:
   - everything in the repository is in English; UI strings live only in `src/i18n/`, and a new
     string goes into all four languages (English, French, Spanish, Italian);
   - every touch target is at least 44×44 px, and the app keeps working offline;
   - a change to the stored project bumps `SCHEMA_VERSION` and adds a migration and a test.
4. Start every new source file with the license line:
   ```ts
   // SPDX-License-Identifier: MPL-2.0
   ```
   (`/* SPDX-License-Identifier: MPL-2.0 */` in CSS). A unit test checks it.
5. Run the checks before you push:
   ```bash
   npm run typecheck && npm test && npm run build
   npm run e2e          # when the UI changes
   ```
6. Open a pull request against `dev` that says what changes and how you tested it, with a
   screenshot for a visible change.

## Sign your commits (DCO)

We use the [Developer Certificate of Origin](https://developercertificate.org) instead of a
contributor agreement. By signing off a commit you state that you wrote it, or have the right to
submit it, under the project's license. Add the line with `-s`:

```bash
git commit -s -m "Fix the fall marker on matched holds"
```

which appends `Signed-off-by: Your Name <you@example.com>` to the message. Commits without it
cannot be merged. You keep the copyright on what you write; it is shared under MPL-2.0 like the
rest of the code.

## License, name and content

- Code: [Mozilla Public License 2.0](./LICENSE). If you distribute a modified version, the files
  you changed stay under MPL-2.0 and their source must be available.
- The name and the icon are not covered by the license: see [`TRADEMARKS.md`](./TRADEMARKS.md).
- Fonts, example photos and other assets have their own terms: see [`ASSETS.md`](./ASSETS.md).

## Reporting problems

- Bugs and ideas: open an issue.
- Security problems: do not open a public issue, see [`SECURITY.md`](./SECURITY.md).
