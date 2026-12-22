# Development

Requires Node 24 or newer (npm 11).

```bash
npm install
npm run dev               # dev server (ESV on by default; MANNA_ESV=0 turns it off)
npm test                  # unit tests (Vitest, single run)
npm run test:e2e          # browser tests (Playwright) against the static build
npm run test:anki         # Anki import check (needs uv)
npm run check             # type check
npm run lint              # prettier + eslint
npm run build             # static site into build/
npm run build:text        # download the USFM sources and regenerate static/text/
npm run build:catechisms  # regenerate static/catechisms/
```

The browser tests need `npx playwright install chromium firefox` once. `BASE_URL=https://example.org npm run test:e2e` runs them against a site that is already running.

Other scripts in `scripts/` run with `npx tsx scripts/<name>.ts`.

## Layout

- `src/lib/core/`: the logic, in plain TypeScript with no framework imports: reference parsing, verse splitting, card and `.apkg` generation. Tests sit beside the code.
- `src/lib/ui/`, `src/routes/`: the SvelteKit pages and components (Svelte 5, Tailwind, Bits UI).
- `static/text/`: the Bible text, one JSON file per book and translation. It is converted from [eBible.org](https://ebible.org/) USFM and committed, so these translations need no other service.
- `static/catechisms/`: one JSON file per catechism.
- `presets/`: the example lists offered on the home page.
- `worker/`: the ESV proxy (see [deploying](deploying.md)).

## Golden files

`tests/golden/` holds text and cards for a set of passages, written out for a person to read. They are checked by `npm test`. After an intended change, update them with `npx vitest run -u`.

## Anki import check

`scripts/anki-import-check.py` imports generated decks into Anki's own importer and checks that an update keeps scheduling and that the deck options preset works. Run it after changing anything under `src/lib/core/anki/`:

```bash
npm run test:anki
```

## Note type invariants

The note type id and its field list (`Reference, Context, Answer, Hint, Info`) must never change, or existing decks stop updating in place. A change to the card template or CSS needs a `TEMPLATE_VERSION` bump and a new `NOTETYPE_MOD` in `src/lib/core/anki/notetype.ts`.

## Deck options preset

Every package carries a "manna.cards" preset with 3 new cards a day. Anki imports it only when "Import any deck presets" is on, and remembers that choice for the next import. It adds the preset once, by id, and never updates it, so users keep their own changes. Leave `MANNA_CONF_ID` in `src/lib/core/anki/apkg.ts` alone: a new id gives every user a second preset. With the option on, a deck the user moved to another preset goes back to this one on each import.

## Other languages

See [Bibles in other languages](other-languages.md) for the translations and code changes already looked into.
