/**
 * Writes packages for scripts/anki-import-check.py the way the app does, and a manifest.json of
 * what is in them:  npx tsx scripts/make-test-apkg.ts <out-dir>
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import initSqlJs from 'sql.js';
import { writeApkg } from '../src/lib/core/anki/apkg.ts';
import { buildDeck } from '../src/lib/core/build.ts';
import { cleanupSearch } from '../src/lib/core/diff.ts';
import type { BookText, DeckDefinition } from '../src/lib/core/model.ts';
import { toggleBreak, verseWords } from '../src/lib/core/units.ts';

const out = process.argv[2];
const SQL = await initSqlJs();
const manifest: Record<string, object> = {};

const john: BookText = JSON.parse(
	readFileSync(new URL('../static/text/bsb/JHN.json', import.meta.url), 'utf8')
);
const edited = structuredClone(john);
const [line] = edited.chapters[2][15].lines;
line.text = line.text.replace('one and only Son', 'only begotten Son');

async function write(name: string, def: DeckDefinition, text = john) {
	const load = {
		books: async () => ({ JHN: text }),
		catechism: () => Promise.reject(new Error('not used'))
	};
	const exportedAt = 1_800_000_000 + def.revision * 86_400;
	const { build, errors } = await buildDeck(def, load, exportedAt);
	if (errors.length) throw new Error(errors[0].message);
	writeFileSync(join(out, `${name}.apkg`), writeApkg(build, SQL));
	manifest[name] = { ...build, search: cleanupSearch(def) };
}

const v1: DeckDefinition = {
	v: 1,
	id: 'k3f9x2ab',
	name: 'Import Check',
	translation: 'bsb',
	list: 'John 3:16-17\nJohn 3:18\nJohn 3:19\nJohn 3:20',
	breaks: {},
	revision: 1
};
// 16 is corrected, 19 removed, and 21 added before 18.
const v2 = { ...v1, list: 'John 3:16-17\nJohn 3:21\nJohn 3:18\nJohn 3:20', revision: 2 };
const split = toggleBreak([line], [], verseWords([line]).indexOf('Son,'));

await write('v1', v1);
await write('v2', v2, edited);
await write('v2Renamed', { ...v2, name: 'Import Check Renamed' }, edited);
await write('v3Split', { ...v2, breaks: { 'JHN.3.16': split }, revision: 3 }, edited);
await write('otherDeck', { ...v1, id: 'zzzz9999', name: 'Other Deck' });

writeFileSync(join(out, 'manifest.json'), JSON.stringify(manifest));
