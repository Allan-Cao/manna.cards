import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOKS } from '../src/lib/core/books.ts';
import type { BookText, StoredVerse } from '../src/lib/core/model.ts';
import { versificationFor } from '../src/lib/core/versification.ts';
import { parseUsfm, versificationOf } from './build-text.ts';

const parse = (body: string) =>
	parseUsfm(`\\id PSA - test\n\\h Test\n\\mt1 Test\n${body}\n`, 'bsb');

/** One string per line: "¶" starts a paragraph, ">" is one indent level, "~" is a selah line. */
const show = (verse: StoredVerse) =>
	verse.lines.map(
		(l) => (l.paragraph ? '¶' : '') + '>'.repeat(l.indent) + (l.selah ? '~' : '') + l.text
	);

/** Verse number to shown lines, for a chapter 1 with this body. */
const chapter = (body: string) =>
	Object.fromEntries(parse(`\\c 1\n${body}`).chapters[0].map((v) => [v.v, show(v)]));

describe('parseUsfm: lines', () => {
	it.each<[string, string, Record<number, string[]>]>([
		[
			'joins source lines of prose',
			'\\p\n\\v 1 For I am\nconvinced.',
			{ 1: ['¶For I am convinced.'] }
		],
		[
			'starts a paragraph at \\b, not at a bare \\m',
			'\\p\n\\v 1 a\n\\b\n\\m\n\\v 2 b\n\\v 3 c\n\\m\n\\v 4 d',
			{ 1: ['¶a'], 2: ['¶b'], 3: ['c'], 4: ['d'] }
		],
		[
			'breaks lines inside a verse',
			'\\q1\n\\v 19 my strength.\n\\q2 high places.\n\\p For the director.',
			{ 19: ['¶my strength.', '>high places.', '¶For the director.'] }
		],
		[
			'reads the other paragraph and list styles',
			'\\p\n\\v 1 a\n\\pmo\n\\v 2 b\n\\pc HOLY\n\\pi1\n\\v 3 c\n\\mi d\n\\li1\n\\v 4 e\n\\li2 f\n\\nb\n\\v 5 g',
			{ 1: ['¶a'], 2: ['¶b', '¶HOLY'], 3: ['¶>c', '>d'], 4: ['e', '>f'], 5: ['g'] }
		],
		[
			'indents poetry by its level',
			'\\q1\n\\v 1 a\n\\q2 b\n\\q3 c\n\\q4 d\n\\b\n\\q1\n\\v 2 e',
			{ 1: ['¶a', '>b', '>>c', '>>>d'], 2: ['¶e'] }
		],
		[
			'keeps the indent for a verse with no marker before it',
			'\\q1\n\\v 1 a\n\\q2\n\\v 2 b\n\\v 3 c',
			{ 1: ['¶a'], 2: ['>b'], 3: ['>c'] }
		],
		[
			'turns the KJV pilcrow into a paragraph',
			'\\p\n\\v 1 a\n\\v 2 \\wj ¶ And\\wj*\n\\v 3 \\wj  That\\wj*',
			{ 1: ['¶a'], 2: ['¶And'], 3: ['That'] }
		],
		[
			'splits LSV poetry at "||" and drops its acrostic letter',
			'\\p\n\\v 1 [ALEPH] O the \\w blessedness|strong="H1"\\w*, || They walk.',
			{ 1: ['¶O the blessedness,', 'They walk.'] }
		],
		[
			'drops the LSV "[ALEPH-BET]" label wherever it stands, but no other bracketed words',
			'\\p\n\\v 1 BY [SONS]. [ALEPH-BET] I [am] here, || [ALEPH-BET] || Yes.\n\\v 2 [ALEPH-BET] A',
			{ 1: ['¶BY [SONS]. I [am] here,', 'Yes.'], 2: ['A'] }
		],
		[
			'drops headings, references, speakers and acrostic letters',
			'\\cl Psalm\n\\ms1 BOOK I\n\\s1 The Two Paths\n\\r (Matthew 5:3)\n\\sp Beloved\n\\qa ALEPH\n\\q1\n\\v 1 a\n\\s1 \\tl  ב BETH.\\tl*\n\\d \\w HE|strong="H3588"\\w*\n\\q1\n\\v 2 b',
			{ 1: ['¶a'], 2: ['b'] }
		],
		[
			'leaves out a verse that is only a note (WEB) or a "-" (LSV)',
			'\\p\n\\v 1 a\n\\v 2 \\f + \\ft Some manuscripts add: “Two”\\f*\n\\v 3 -\n\\v 5 b',
			{ 1: ['¶a'], 5: ['b'] }
		]
	])('%s', (_, body, expected) => {
		expect(chapter(body)).toEqual(expected);
	});

	it('does not start a paragraph in a chapter that opens with \\nb', () => {
		expect(show(parse('\\c 1\n\\p\n\\v 1 a\n\\c 2\n\\nb\n\\v 1 b').chapters[1][0])).toEqual(['b']);
	});

	it('does not carry the indent into the next chapter (BSB Zechariah 12)', () => {
		const chapters = parse('\\c 1\n\\q2\n\\v 1 a\n\\c 2\n\\v 1 b').chapters;
		expect(show(chapters[1][0])).toEqual(['¶b']);
	});
});

describe('parseUsfm: Selah', () => {
	it.each([
		['BSB \\qr', 'a\n\\qr Selah', ['¶a', '~Selah']],
		['BSB Higgaion Selah', 'a\n\\qr Higgaion Selah', ['¶a', '>Higgaion', '~Selah']],
		['BSB \\qr without a Selah', 'a\n\\qr declares the LORD.', ['¶a', '>declares the LORD.']],
		['WEB \\qs', 'a swelling. \\qs Selah.\\qs*', ['¶a swelling.', '~Selah']],
		['WEB Meditation. Selah', 'a \\qs Meditation. Selah.\\qs*', ['¶a', '>Meditation.', '~Selah']],
		['WEB before a dash', 'the Lord— \\qs Selah—\\qs*', ['¶the Lord—', '~Selah']],
		['KJV at the end, before a note', 'a. Selah.\\f + \\ft Heb.\\f*', ['¶a.', '~Selah']],
		['KJV with a colon', 'wilderness; Selah:', ['¶wilderness;', '~Selah']],
		['KJV mid-verse', 'Paran. Selah. His glory', ['¶Paran.', '~Selah', 'His glory']],
		['the place name', 'and took Selah by war', ['¶and took Selah by war']]
	])('%s', (_, text, expected) => {
		expect(chapter(`\\q1\n\\v 3 ${text}`)).toEqual({ 3: expected });
	});
});

describe('parseUsfm: text inside a line', () => {
	it.each([
		[
			'notes',
			'faith.”\\x + \\xt Hab 2:4\\x* only \\f + \\ft Or\\f* Son \\f + \\fq He\\f*, yes',
			'faith.” only Son, yes'
		],
		['a note before a dash', 'exile \\f + \\ft Possibly Milcom\\f*—', 'exile—'],
		[
			"Strong's numbers",
			'\\w is|strong="H1"\\w* \\wj \\+w Verily|strong="G2"\\+w*\\wj*',
			'is Verily'
		],
		[
			'character markers',
			'\\wj  born \\+add of\\+add* the\\wj* \\bk Book\\bk*, \\tl Eli\\tl*',
			'born of the Book, Eli'
		],
		[
			'the divine name',
			'\\nd Lord\\nd* the \\+nd LORD’s\\+nd* \\nd \\+w Jah|x="1"\\+w*\\nd*',
			'LORD the LORD’s JAH'
		],
		['quote marks split by a no-break space', '‘walk.’\u00a0”  —yes', '‘walk.’” —yes'],
		['LSV brackets', 'In [the] \\bd [[\\bd*\\it or\\it* x\\bd ]]\\bd*', 'In [the] [[or x]]']
	])('%s', (_, text, expected) => {
		expect(chapter(`\\p\n\\v 1 ${text}`)).toEqual({ 1: ['¶' + expected] });
	});
});

describe('parseUsfm: psalm titles', () => {
	it('puts \\d on verse 1, without its notes', () => {
		const [verse] = parse(
			'\\c 1\n\\s1 Heading\n\\d Of David.\\f + \\ft A term.\\f* A song.\n\\b\n\\q1\n\\v 1 God'
		).chapters[0];
		expect(verse).toEqual({
			v: 1,
			title: 'Of David. A song.',
			lines: [{ text: 'God', indent: 0, paragraph: true }]
		});
	});

	it('ignores an empty \\d (BSB Zechariah 12)', () => {
		expect(parse('\\c 1\n\\d\n\\v 1 a').chapters[0][0]).not.toHaveProperty('title');
	});
});

describe('parseUsfm: failures', () => {
	it.each([
		['a verse bridge', '\\c 1\n\\p\n\\v 1-2 a', /bridge/],
		['verses out of order', '\\c 1\n\\p\n\\v 2 a\n\\v 1 b', /order/],
		['chapters out of sequence', '\\c 2\n\\p\n\\v 1 a', /sequence/],
		['text outside a verse', '\\c 1\n\\p Stray\n\\v 1 a', /outside/],
		['a verse with no text', '\\c 1\n\\p\n\\v 1\n\\v 2 b', /PSA 1:1: verse has no text/],
		['a title after verse 1', '\\c 1\n\\q1\n\\v 1 a\n\\d Of David.', /title/],
		['an unknown marker', '\\c 1\n\\p\n\\v 1 In \\zzz the\\zzz*', /\\zzz/],
		['an unclosed note', '\\c 1\n\\p\n\\v 1 a \\f + \\ft note', /\\f/],
		[
			'an unclosed footnote before another note',
			'\\c 1\n\\p\n\\v 1 a \\f + \\ft x\n\\v 2 b \\f + \\ft y\\f*',
			/PSA: unclosed note .*ft x/
		],
		[
			'an unclosed cross-reference before a chapter',
			'\\c 1\n\\p\n\\v 1 a \\x + \\xt x\n\\c 2\n\\p\n\\v 1 b \\x + \\xt y\\x*',
			/PSA: unclosed note .*xt x/
		]
	])('rejects %s', (_, body, message) => {
		expect(() => parse(body)).toThrow(message);
	});
});

it('versificationOf records the highest verse number of each chapter', () => {
	expect(versificationOf([parse('\\c 1\n\\p\n\\v 1 a\n\\v 3 c\n\\c 2\n\\p\n\\v 1 a')])).toEqual({
		PSA: [3, 1]
	});
});

// The committed output in static/text.

type Bundled = 'bsb' | 'web' | 'kjv' | 'lsv';
const textDir = (t: Bundled) => new URL(`../static/text/${t}/`, import.meta.url);
const stored = (t: Bundled, book: string): BookText =>
	JSON.parse(readFileSync(new URL(`${book}.json`, textDir(t)), 'utf8'));
const lines = (t: Bundled, book: string, c: number, v: number) =>
	stored(t, book)
		.chapters[c - 1].find((x) => x.v === v)
		?.lines.map((l) => l.text);

/** Words made only of punctuation that the source itself has. */
const PUNCTUATION_WORDS_IN_SOURCE = new Set([
	'EPH 3:14 ...', // BSB
	// LSV closes a verse with the "[[" that opens the bracketed passage the next verse starts.
	'MRK 16:8 [[',
	'JHN 7:52 [['
]);

describe.each<Bundled>(['bsb', 'web', 'kjv', 'lsv'])('generated text: %s', (t) => {
	const books = BOOKS.map((b) => stored(t, b.id));

	it('has one file per book and agrees with versification.json', () => {
		expect(readdirSync(textDir(t)).sort()).toEqual(BOOKS.map((b) => `${b.id}.json`).sort());
		expect(versificationOf(books)).toEqual(versificationFor(t));
	});

	it('has no markup, stray spaces, empty lines or punctuation-only words', () => {
		const problems: string[] = [];
		for (const { book, chapters } of books) {
			chapters.forEach((verses, i) => {
				for (const v of verses) {
					const where = `${book} ${i + 1}:${v.v}`;
					if (!v.lines.length) problems.push(`${where}: no lines`);
					for (const text of [v.title ?? 'x', ...v.lines.map((l) => l.text)]) {
						const stray = text
							.split(/\s+/)
							.some(
								(w) => !/[\p{L}\p{N}]/u.test(w) && !PUNCTUATION_WORDS_IN_SOURCE.has(`${where} ${w}`)
							);
						if (stray || text !== text.trim() || /[\\|¶\uE000]|strong=| {2}|[¹²³⁰-⁹]/.test(text)) {
							problems.push(`${where}: "${text}"`);
						}
					}
				}
			});
		}
		expect(problems).toEqual([]);
	});
});

describe('generated text: translation facts', () => {
	it('leaves BSB Matthew 17:21 out but still counts 27 verses', () => {
		expect(lines('bsb', 'MAT', 17, 21)).toBeUndefined();
		expect(versificationFor('bsb').MAT[16]).toBe(27);
	});

	it('uses the WEB edition that says LORD, not Yahweh', () => {
		expect(lines('web', 'PSA', 23, 1)).toEqual([
			'The LORD is my shepherd;',
			'I shall lack nothing.'
		]);
	});

	it('keeps the LSV psalm title and YHWH inside verse 1', () => {
		expect(lines('lsv', 'PSA', 23, 1)![0]).toBe(
			'A PSALM OF DAVID. YHWH [is] my shepherd, I do not lack,'
		);
	});
});
