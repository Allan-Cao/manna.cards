# CLAUDE.md

manna.cards is a static SvelteKit 3 site that builds Anki decks (`.apkg`) for memorizing Scripture. All logic runs in the browser. Commands, layout and the rules that protect existing Anki decks are in [docs/development.md](docs/development.md).

## ESV: hard rules

Crossway's terms forbid any AI system from using, accessing or processing the ESV text. Claude and its subagents must never fetch, read, print or screenshot it.

- Never call api.esv.org or `/api/esv/passage`, and never open a page or deck that shows ESV text. Use synthetic text and mocks. The owner checks real output by hand.
- Run the dev server as `MANNA_ESV=0 npm run dev`.
- Never run `scripts/build-esv-versification.ts`; it calls the API.
- Never deploy the ESV to production or the beta, expose the API key to the client, or commit ESV text.

## Conventions

- Simple beats clever. Delete before you add.
- `src/lib/core/` has no framework code and uses relative imports only (ESLint enforces it). Write its tests first, beside the code.
- UI is Bits UI styled with Tailwind classes. The only stylesheet is `src/routes/layout.css` (fonts and colour tokens).
- Backgrounds stay plain paper: show state with borders, text colour and underlines, not fills. Card text in previews uses `font-serif`, as in Anki.
- Conventional Commits, committed often.

## SvelteKit 3 differs from Kit 2

- There is no `svelte.config.js`; options are in `sveltekit({...})` in `vite.config.ts`.
- `$lib` is `#lib` (from `package.json` `"imports"`), and imports need the file extension.
- `$app/stores` is `$app/state`, `$app/environment` is `$app/env`, and `$env/*` is `$app/env/*`.
- `/deck/[id]` renders only in the browser: `static/_redirects` serves it the fallback page, `404.html`.

## Working with Claude

- Do the work in subagents to keep the main session's context clear, using Opus 5.6 or Sonnet 5.6 at medium effort. The main session coordinates and decides.
