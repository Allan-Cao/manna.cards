# CLAUDE.md

manna.cards is a static web app that builds Anki decks (`.apkg`) for memorizing Scripture. Each card asks for one verse (long verses are split into parts), with the previous verse shown as a lead-in. All logic runs in the browser. There are no server routes.

Scripts in `scripts/` run with `npx tsx scripts/<name>.ts`.

## SvelteKit 3 differences from Kit 2 (confirmed in this scaffold)

- No `svelte.config.js`. Kit options are passed to `sveltekit({...})` in `vite.config.ts`; the adapter is set there (`adapter: adapter({ fallback: '404.html' })`).
- `$lib` is replaced by `#lib`, a Node subpath import declared in `package.json` `"imports"` (`#lib` and `#lib/*`). Include file extensions: `#lib/foo.js`.
- tsconfig extends `$app/tsconfig` instead of `./.svelte-kit/tsconfig.json`, with explicit `include` and `"types": ["$app/types", "node"]`.
- Layout and page props types are imported from `./$types` (`LayoutProps`).
- Vitest config lives in `vite.config.ts` (`test` key). Node >=24 (npm 11), TypeScript 6, Vite 8.
- Other removals in the migration guide (not used here yet): `$app/stores` (use `$app/state`), `$app/environment` (now `$app/env`), `$env/*` (deprecated for `$app/env/private` and `$app/env/public`).

## Static output

adapter-static builds into `build/` with the app shell as `404.html`. Client-only routes (`/deck/[id]`) are served from it: `static/_redirects` rewrites `/deck/*` to it with status 200, and any other unknown path gets it with status 404.

Hosting is Cloudflare Workers static assets. `static/_headers` caches the hashed files under `/_app/immutable/`. `npm run deploy` ships prod (`wrangler.production.toml`: the `manna-cards` Worker on manna.cards, static files only, no Worker script). `wrangler.toml` is the `bible-memorization` Worker (assets plus the ESV proxy in `worker/`): `npm run deploy:beta` ships the open beta (production build, no ESV) to bible-memorization.allancao.workers.dev; `npm run deploy:esv` uploads an ESV-enabled version to the `esv-` preview URL without deploying it.

ESV is preview-only until Crossway confirms by email that it is allowed. Never deploy ESV to prod or the beta, never expose the API key to the client, and never commit ESV text (tests use synthetic text).

Crossway's API terms say the ESV text may not be used, accessed or processed by any AI system. So Claude and its subagents must never fetch, read, print or screenshot real ESV text: no calls to api.esv.org or the `/api/esv/passage` proxy, and no opening pages or decks that show ESV text. Use synthetic text and mocks; the owner checks real ESV output by hand.

- `npm run dev` turns ESV on by default, so Claude runs it as `MANNA_ESV=0 npm run dev`. That hides ESV in the UI but the dev proxy still answers, so never request it.
- `scripts/build-esv-versification.ts` calls the ESV API. The owner runs it, not Claude.

## Conventions

- Core is framework-free and uses relative imports only. ESLint forbids `svelte`, `svelte/*`, `@sveltejs/*`, `$app/*` and `#lib` imports under `src/lib/core/`.
- Write tests first (TDD) for all core logic. Tests live beside the code as `*.test.ts` in `src/lib/core/` and `scripts/`, run in plain Node.
- UI is built from Bits UI primitives styled with Tailwind utility classes. No hand-written CSS: the only stylesheet, `src/routes/layout.css`, is `@import 'tailwindcss';` plus one `@theme` block for the fonts and the Umber colour tokens.
- Look: Figtree (body) and Averia Serif Libre (headings, bold, 18px and up), self-hosted from Fontsource. Umber tokens (`paper`, `ink`, `muted`, `accent`, `line`, `field`, each with a `-dark` partner used under `dark:`). Backgrounds stay plain paper: show state with borders, text colour and underlines, not fills. Card text in previews keeps `font-serif`, since Anki cards use Anki's own font.
- Conventional Commits, committed often.
- No backward-compatibility obligations to the old Python tool.

## Working with Claude

- Use subagents liberally: hand investigation and implementation to Sonnet or Haiku subagents, and keep the main session for coordination and decisions, to preserve its context.
