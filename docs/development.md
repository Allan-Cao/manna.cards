# Development

```bash
npm run dev               # dev server; MANNA_ESV=0 hides the ESV
npm test                  # unit tests
npm run test:e2e          # browser tests (once: npx playwright install chromium firefox)
npm run test:anki         # imports real packages into Anki's own importer (needs uv)
npm run check             # types
npm run lint              # prettier + eslint
npm run build             # static site into build/
npm run build:text        # rebuild static/text/ from eBible.org
npm run build:catechisms  # rebuild static/catechisms/
```

## Layout

- `src/lib/core/`: all the logic, with no framework imports. A list becomes references, then planned cards, then notes, then an `.apkg`. Start at `build.ts`.
- `src/lib/ui/`, `src/routes/`: Svelte components and pages.
- `static/text/`, `static/catechisms/`: the texts, as committed JSON.
- `presets/`: the ready-made lists on the home page.
- `worker/`: the ESV proxy, for the preview site only.
- `tests/golden/`: sample cards, written out to be read by a person. Update them with `npx vitest run -u`.

## Do not break existing Anki decks

- Note GUIDs, `MODEL_ID` and the field list (`Reference, Context, Answer, Hint, Info`) never change, or updates stop reaching the cards people already have.
- After changing the card template or CSS, set `NOTETYPE_MOD` in `src/lib/core/anki/notetype.ts` to the current time (`date +%s`), or Anki keeps the old template.
- `MANNA_CONF_ID` in `apkg.ts` never changes, or everyone gets a second preset. Anki adds the preset once and never updates it.
- Run `npm run test:anki` after changing anything in `src/lib/core/anki/`.

## Deploying

The site is static files on Cloudflare Workers. Each command builds first:

| Command               | Goes to                                                               | ESV |
| --------------------- | --------------------------------------------------------------------- | --- |
| `npm run deploy`      | manna.cards                                                           | no  |
| `npm run deploy:beta` | bible-memorization.allancao.workers.dev                               | no  |
| `npm run deploy:esv`  | esv-bible-memorization.allancao.workers.dev, behind Cloudflare Access | yes |

## ESV

The ESV is on the preview site only, until Crossway gives permission.

- The API key is never published. `worker/` calls api.esv.org with it, stores nothing, and answers only on preview hosts.
- For local use, put `ESV=<key>` in `.env`. `npm run esv:secret` uploads it for the preview site without deploying anything. Do not use `wrangler secret put`: it deploys the latest version, which may be the ESV one, to the beta.
- Crossway forbids AI systems from reading the ESV text. See [CLAUDE.md](../CLAUDE.md).

## Other languages

Not being worked on. [Bibles in other languages](other-languages.md) lists the translations and code changes already looked into.
