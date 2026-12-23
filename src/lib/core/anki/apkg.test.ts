import { createRequire } from 'node:module';
import { strFromU8, unzipSync } from 'fflate';
import initSqlJs from 'sql.js';
import { describe, expect, it } from 'vitest';
import type { DeckBuild, NoteSpec } from '../model.ts';
import { writeApkg } from './apkg.ts';

const wasm = createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm');
const SQL = await initSqlJs({ locateFile: () => wasm });

const note = (verse: number): NoteSpec => ({
	guid: `bm1:k3f9x2ab:bsb:JHN.3.${verse}:0`,
	fields: {
		Reference: `John 3:${verse}`,
		Context: '<div class="line">&lt;prev&gt; &amp; “quotes”</div>',
		Answer: `<div class="line">answer ${verse}</div>`,
		Hint: 'a',
		Info: 'BSB'
	}
});
const build = (overrides: Partial<DeckBuild> = {}): DeckBuild => ({
	deckName: 'Memory Verses',
	notes: [note(18), note(16), note(17)],
	tag: 'bm::k3f9x2ab::r1',
	exportedAt: 1_800_000_000,
	...overrides
});

/** The rows of a table of the package's collection. */
function rows(b: DeckBuild, table: 'col' | 'notes' | 'cards') {
	const db = new SQL.Database(unzipSync(writeApkg(b, SQL))['collection.anki2']);
	const [{ columns, values }] = db.exec(`SELECT * FROM ${table} ORDER BY id`);
	db.close();
	return values.map((v) => Object.fromEntries(columns.map((c, i) => [c, v[i]])));
}

// That Anki accepts the package, and updates decks from it, is tested by `npm run test:anki`.
describe('writeApkg', () => {
	it('zips a collection and an empty media map, the same bytes for the same build', () => {
		const bytes = writeApkg(build(), SQL);
		const files = unzipSync(bytes);
		expect(Object.keys(files)).toEqual(['collection.anki2', 'media']);
		expect(strFromU8(files.media)).toBe('{}');
		expect(writeApkg(build(), SQL)).toEqual(bytes);
	});

	it('puts the deck, with its description, on the manna.cards preset', () => {
		const [col] = rows(build({ description: 'Text <b>notice</b>.' }), 'col');
		const decks = Object.values(JSON.parse(col.decks as string));
		expect(decks).toEqual([
			expect.objectContaining({ id: 1, name: 'Default', conf: 1 }),
			expect.objectContaining({
				name: 'Memory Verses',
				desc: 'Text <b>notice</b>.',
				conf: 1700000000124
			})
		]);
		expect(JSON.parse(col.dconf as string)[1700000000124]).toMatchObject({
			name: 'manna.cards',
			new: { perDay: 3 }
		});
	});

	it('writes the notes in order, dated by the export and tagged with the revision', () => {
		const notes = rows(build(), 'notes');
		expect(notes.map((n) => n.guid)).toEqual(build().notes.map((n) => n.guid));
		expect(notes[0]).toMatchObject({
			mid: 1_794_614_401,
			mod: 1_800_000_000,
			tags: ' bm::k3f9x2ab::r1 ',
			sfld: 'John 3:18',
			flds: Object.values(note(18).fields).join('\x1f')
		});
	});

	it('writes one new card per note, due in order, in the deck', () => {
		const [col] = rows(build(), 'col');
		const cards = rows(build(), 'cards');
		expect(cards.map((c) => c.due)).toEqual([0, 1, 2]);
		expect(cards.map((c) => c.nid)).toEqual(rows(build(), 'notes').map((n) => n.id));
		for (const card of cards) {
			expect(card).toMatchObject({
				did: JSON.parse(col.conf as string).curDeck,
				type: 0,
				queue: 0
			});
		}
	});

	it('refuses two notes with one guid, as Anki would drop one', () => {
		expect(() => writeApkg(build({ notes: [note(16), note(16)] }), SQL)).toThrow('Duplicate guid');
	});
});
