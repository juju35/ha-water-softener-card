# Repository guide for agents

## Commits
- Write every commit message in **English**, following **Conventional Commits**:
  `type(scope): subject` — types: `feat`, `fix`, `chore`, `docs`, `style`, `refactor`,
  `perf`, `test`, `build`, `ci`, `revert`. Subject in imperative mood, lower case,
  no trailing period, ≤ 72 chars.
- Author identity must be **juju35** (`juju35 <julienstephan29@gmail.com>`), never an assistant identity.
- Keep history clean and linear: small, focused commits, one logical change each.
- `main` is protected by a ruleset: **squash-merge only**, the commit message is the PR
  **title + description**; tags follow a `v*` ruleset.

## Before opening a PR — run the checks locally
```sh
pre-commit run -a
npx --yes jscpd@5.4.2 .
npm run check
node --test test/*.test.mjs
```

## Releasing — how it works here
**No merge publishes a release**, a `feat` or a `fix` included: a release is started by hand only, with the Release
workflow (`gh workflow run release.yml`), when the maintainer asks for it. It publishes the version of `main` if it
has no tag yet. **Never create a tag by hand.**

## Bumping the version
This is a **CARD** repo. A bump is complete only when **every** file below
carries the new version, updated together in one commit:
1. `CHANGELOG.md` → add a "## X.Y.Z - YYYY-MM-DD" section at the top (`### Features` | `Fixes` | `Performance` | `Maintenance`).
2. `package.json` → `"version": "X.Y.Z"`.
3. `package-lock.json` → run `npm install` so its version matches (CI checks it).
- A change that waits for the next version goes under `## Unreleased` at the top of the changelog, without a
  bump; the next bump turns that heading into its own `## X.Y.Z - YYYY-MM-DD` section.

## Source layout
- `src/` holds ES modules (entry `src/index.js`), concatenated in order by `scripts/bundle.mjs` (called by `scripts/build.mjs`) into `dist/water-softener-card.js`.
- Translations: one file per language in `src/i18n/<lang>.js`, split per language at build by `scripts/i18n-split.mjs` (22 languages: en, fr, de, es, it, nl, pt, pl, sr, sr-Latn, ro, da, sv, bg, ru, uk, hu, sk, cs, sl, lv, el).
- `npm run build` ends with `scripts/minify.mjs` (esbuild): what is released and captured is minified, never the sources or what the unit tests read.

## Conventions
- Prefer YAML over UI configuration; keep configurations minimal; test iteratively.
- Keep `ha-*` repos **independent**: no shared/factored code across repos.
- English-only README and screenshots; mock/neutral data in any published screenshot.
- Call it the **Marketplace** (Home Assistant 2026.11), not HACS, in docs, issue comments and user replies.
- Reply to GitHub issues in the **language of the issue / reporter**, not French by default.
