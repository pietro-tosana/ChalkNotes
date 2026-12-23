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
   // SPDX-License-Identifier: AGPL-3.0-only
   ```
   (`/* SPDX-License-Identifier: AGPL-3.0-only */` in CSS). A unit test checks it.
5. Run the checks before you push:
   ```bash
   npm run typecheck && npm test && npm run build
   npm run e2e          # when the UI changes
   ```
6. Open a pull request against `dev` that says what changes and how you tested it, with a
   screenshot for a visible change.

## Contributor terms

ChalkNotes is offered under two licenses: the AGPL-3.0 for everyone, and a commercial license for
companies that cannot meet the AGPL's terms (see the README). To keep that possible, every
contribution comes with these terms, which you accept by opening a pull request:

1. You wrote the contribution, or have the right to submit it.
2. You keep the copyright on it.
3. You grant the project's author a perpetual, worldwide, non-exclusive, royalty-free and
   irrevocable license to use, change, distribute and sublicense it, under the AGPL-3.0 and under
   any other license, including commercial ones.

Sign off each commit to confirm it (`git commit -s`), which appends
`Signed-off-by: Your Name <you@example.com>` to the message. Commits without it cannot be merged.

## License, name and content

- Code: [GNU Affero General Public License 3.0](./LICENSE). If you distribute a modified version,
  or let people use it over a network, its whole source must be available under the AGPL-3.0.
- The name and the icon are not covered by the license: see [`TRADEMARKS.md`](./TRADEMARKS.md).
- Fonts, example photos and other assets have their own terms: see [`ASSETS.md`](./ASSETS.md).

## Reporting problems

- Bugs and ideas: open an issue.
- Security problems: do not open a public issue, see [`SECURITY.md`](./SECURITY.md).
