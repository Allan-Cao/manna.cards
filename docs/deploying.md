# Deploying

The site is static files served by Cloudflare Workers static assets. All three commands build first:

```bash
npm run deploy:beta  # wrangler.toml: bible-memorization.allancao.workers.dev, open beta (production build, no ESV)
npm run deploy:esv   # wrangler.toml: esv-bible-memorization.allancao.workers.dev, a preview URL with ESV
npm run deploy       # wrangler.production.toml: manna.cards, static only (no Worker script, no ESV)
```

The beta and ESV preview builds are marked `noindex` (`scripts/noindex-build.ts`).

Any static host works if it serves `404.html` for unknown paths and `/deck/*` (see `static/_redirects`).

## ESV (preview only)

The ESV (api.esv.org) is enabled only on the `esv-` preview URL, which is behind Cloudflare Access. `deploy:esv` runs `wrangler versions upload --preview-alias esv`, so it never changes the live beta deployment. Crossway's terms forbid sharing or publishing the API key, so it stays server-side: `worker/index.ts` serves `GET /api/esv/passage?q=...` (the only route that runs the Worker; `run_worker_first = ["/api/*"]`), calls the API with fixed parameters, and stores nothing. The UI flag `__ESV_ENABLED__` is true only when built with `MANNA_ESV=1` (`deploy:esv`) and in `npm run dev` (set `MANNA_ESV=0` to turn it off).

- Local dev: put `ESV=<key>` in `.env` (gitignored). A Vite middleware runs the same handler (`worker/esv.ts`).
- Preview: `npm run esv:secret` uploads `ESV` from `.env` as the `ESV_API_KEY` Worker secret with `wrangler versions secret put` (never `wrangler secret put`, which would deploy the latest version, possibly the ESV build, to the beta). Secrets are shared by all versions, so `worker/index.ts` serves the proxy only on `*-bible-memorization.allancao.workers.dev` preview hosts (and localhost).

Crossway's terms also forbid AI systems from accessing the ESV text. See the rule in [CLAUDE.md](../CLAUDE.md).
