import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { buildDeck, type BuildResult, type Loaders } from './build.ts';
import { CATECHISMS } from './catechisms.ts';
import type { DeckDefinition, NoteSpec } from './model.ts';
import { verseWords } from './units.ts';

const read = async (path: string) => readFile(new URL(`../../../${path}`, import.meta.url), 'utf8');

/** The committed texts, as the app fetches them. */
const fromDisk: Loaders = {
	books: async (translation, ids) =>
		Object.fromEntries(
			await Promise.all(
				ids.map(async (id) => [id, JSON.parse(await read(`static/text/${translation}/${id}.json`))])
			)
		),
	catechism: async (id) => JSON.parse(await read(`static/catechisms/${id}.json`))
};

const build = (def: Partial<DeckDefinition>, load: Partial<Loaders> = {}) =>
	buildDeck(
		{
			v: 1,
			id: 'k3x9',
			name: 'Memory Verses',
			translation: 'bsb',
			list: '',
			breaks: {},
			revision: 4,
			...def
		},
		{ ...fromDisk, ...load },
		1_800_000_000
	);
const references = (result: BuildResult) => result.build.notes.map((n) => n.fields.Reference);

const unwanted = () => Promise.reject(new Error('this text is not needed'));

describe('buildDeck', () => {
	it('fills the build from the definition and the export time', async () => {
		const { build: made } = await build({ name: '  Parent::Child  ', list: 'John 3:16' });
		expect(made).toMatchObject({
			deckName: 'Parent:Child',
			tag: 'bm::k3x9::r4',
			exportedAt: 1_800_000_000
		});
		expect(made.description).toBeUndefined();
	});

	it('loads each book once, in the deck translation, with the references', async () => {
		const calls: unknown[] = [];
		const result = await build(
			{ translation: 'kjv', list: 'John 3:16\n# H\nPsalm 23:1\nJohn 1:1' },
			{
				books(translation, ids, refs) {
					calls.push([translation, ids, refs.map((r) => r.label)]);
					return fromDisk.books(translation, ids, refs);
				},
				catechism: unwanted
			}
		);
		expect(calls).toEqual([['kjv', ['JHN', 'PSA'], ['John 3:16', 'Psalm 23:1', 'John 1:1']]]);
		expect(references(result)).toEqual(['John 3:16', 'Psalm 23:1', 'John 1:1']);
	});

	it('reports mistakes in either kind of list and builds the rest', async () => {
		const verses = await build({ list: 'John 3:16\nJohn 99\nNotabook 1' });
		expect(verses.errors.map((e) => e.line)).toEqual([2, 3]);
		expect(references(verses)).toEqual(['John 3:16']);
		const questions = await build({ catechism: 'wsc', list: '1\n0\n108' }, { books: unwanted });
		expect(questions.errors.map((e) => e.line)).toEqual([2, 3]);
		expect(references(questions)).toEqual(['WSC 1']);
	});

	it('loads no catechism for an empty list', async () => {
		const result = await build({ catechism: 'wsc' }, { catechism: unwanted });
		expect(result).toMatchObject({ groups: [], errors: [], build: { notes: [] } });
	});

	it('describes the deck with the credit its text asks for, as HTML', async () => {
		const description = async (def: Partial<DeckDefinition>) =>
			(await build(def)).build.description;
		expect(await description({ translation: 'lsv' })).toMatch(
			/copyright © 2020 Covenant Press.*<br><a href="https:\/\/lsvbible\.com">https:\/\/lsvbible\.com<\/a>$/
		);
		expect(await description({ catechism: 'bcc' })).toContain('© 2023 Cross &amp; Crown Press');
	});

	it('checks the ESV limits before loading any text', async () => {
		const result = await build(
			{ translation: 'esv', list: 'Jude 1-14\nJohn 3:16\nbogus' },
			{ books: unwanted }
		);
		expect(result.limitErrors).toHaveLength(1);
		expect(result.errors).toHaveLength(1);
		expect(result).toMatchObject({ groups: [], build: { notes: [] } });
	});

	it('takes a verse missing from the fetched text as omitted, even a whole book', async () => {
		const result = await build(
			{ translation: 'esv', list: 'Matthew 17:21' },
			{ books: async () => ({}) }
		);
		expect(result.groups[0].items[0].items[0].skipped).toBe('omitted');
		expect(result.build.notes).toEqual([]);
	});
});

describe('whole texts', () => {
	it.each([
		...Object.values(CATECHISMS).map(({ id, count }) => ({
			name: id,
			def: async () => ({ catechism: id, list: `1-${count}` }),
			items: count
		})),
		{ name: 'ot.txt', def: async () => ({ list: await read('presets/ot.txt') }), items: 62 },
		{ name: 'nt.txt', def: async () => ({ list: await read('presets/nt.txt') }), items: 64 },
		{ name: 'Psalms', def: async () => ({ list: 'Psalm 1-150' }), items: 2461 }
	])('$name asks every word once, under its own GUID', async ({ def, items: expected }) => {
		const { build: made, groups, errors } = await build(await def());
		expect(errors).toEqual([]);
		const items = groups.flatMap((g) => g.items).flatMap((s) => s.items);
		expect(items).toHaveLength(expected);
		for (const { lines, cards } of items) {
			expect(cards.flatMap((c) => verseWords(c.lines))).toEqual(verseWords(lines));
		}
		expect(new Set(made.notes.map((n) => n.guid)).size).toBe(made.notes.length);
	});
});

// ---------------------------------------------------------------------------------------------
// Golden cards: real text, built as an export would be, written out for a person to judge.

/**
 * Field HTML as text. Each printed line sits right of a `│`, so its indent shows: 4 spaces per
 * level. A verse number stands left of the `│`; a bare `│` line is a paragraph or stanza gap.
 */
function lines(html: string): string[] {
	const out: string[] = [];
	for (const [, classes, vn = '', text] of html.matchAll(
		/<div class="line([^"]*)">(?:<span class="vn">(\d+)<\/span>)?(.*?)<\/div>/g
	)) {
		if (out.length > 0 && classes.includes('para')) out.push(`${''.padEnd(4)} │`);
		const indent = '    '.repeat(Number(/i(\d)/.exec(classes)?.[1] ?? 0));
		out.push(`${vn.padStart(4)} │ ${indent}${text}`);
	}
	return out;
}

function describeNote({ fields, guid }: NoteSpec, i: number): string {
	const block = (label: string, html: string) => {
		const body = lines(html);
		if (body.length === 0) return `${label.padEnd(15)}(none)`;
		return body.map((line, i) => (i === 0 ? label : '').padEnd(8) + line).join('\n');
	};
	return [
		`── ${i + 1}. ${fields.Reference} `.padEnd(72, '─'),
		block('Lead-in', fields.Context),
		block('Answer', fields.Answer),
		block('Hint', fields.Hint),
		`${'Info'.padEnd(15)}${fields.Info}`,
		`${'GUID'.padEnd(15)}${guid}`
	].join('\n');
}

describe('golden cards', () => {
	it.each([
		['psalm-23', 'Psalm 23'],
		['psalm-46', 'Psalm 46'],
		['psalm-51-1-4', 'Psalm 51:1-4'],
		['john-14-1-3-6', 'John 14:1-3, 6'],
		['matthew-17-20-22', 'Matthew 17:20-22'],
		['ephesians-1-3-14', 'Ephesians 1:3-14']
	])('%s', async (file, list) => {
		const { build: made } = await build({ id: 'golden', list });
		await expect(
			`${list} (BSB)\n\n${made.notes.map(describeNote).join('\n\n')}\n`
		).toMatchFileSnapshot(`../../../tests/golden/cards/bsb/${file}.txt`);
	});
});
