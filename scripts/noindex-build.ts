// Marks the built site as noindex. Run after `vite build` for the beta and ESV preview deploys
// (never for `npm run deploy`): `npx tsx scripts/noindex-build.ts`.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const RULE = '/*\n  X-Robots-Tag: noindex\n';

/** Appends the catch-all noindex rule to the contents of a `_headers` file. */
export function withNoindex(headers: string): string {
	if (!headers) return RULE;
	return headers.replace(/\n*$/, '\n\n') + RULE;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const file = process.argv[2] ?? 'build/_headers';
	writeFileSync(file, withNoindex(existsSync(file) ? readFileSync(file, 'utf8') : ''));
}
