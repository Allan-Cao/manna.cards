// Every passage text in this file is made up. It copies the shape of ESV API output (markers,
// indentation, blank lines) but none of its words: the ESV text is copyrighted.
import { describe, expect, it } from 'vitest';
import type { StoredVerse, Versification } from '../model.ts';
import { parseReference } from '../refs.ts';
import {
	checkEsvLimits,
	ESV_MAX_QUERY_LENGTH,
	esvBooks,
	esvId,
	esvQuery,
	esvVersesNeeded,
	parseEsvResponse
} from './esv.ts';

const V: Versification = {
	PSA: [10, 12, 8, 8, ...Array<number>(114).fill(10), 176],
	JHN: [51, 25, 36],
	JUD: [25],
	REV: Array<number>(22).fill(21)
};
const needed = (...list: string[]) =>
	esvVersesNeeded(
		list.map((line) => parseReference(line, V)),
		V
	);
const limits = (...list: string[]) => checkEsvLimits(needed(...list), V);

/** The verses of a response, by id. */
const parse = (parsed: [number, number][], passages: string[]): Record<number, StoredVerse> =>
	Object.fromEntries(parseEsvResponse({ parsed, passages }));

describe('esvVersesNeeded', () => {
	it('lists the id of every verse once, across chapters, and none between ranges', () => {
		expect(needed('John 1:50-2:2', 'Psalm 3:1, 5', 'John 2:1-3', 'Rev 22:21')).toEqual([
			43001050, 43001051, 43002001, 43002002, 19003001, 19003005, 43002003, 66022021
		]);
	});
});

describe('checkEsvLimits', () => {
	it('allows exactly 500 verses, and exactly half of a book rounded down', () => {
		expect(limits('Psalm 5-54')).toEqual([]);
		expect(limits('Jude 1-12', 'Jude 2-3')).toEqual([]);
	});

	it('reports each limit passed', () => {
		expect(limits('Psalm 5-74', 'Jude 1-13')).toEqual([
			'ESV decks are limited to 500 verses, and this one shows 713 (including lead-in verses).',
			'ESV decks may include at most half of a book: Psalms has 1354 verses, so at most 677; this deck shows 700.',
			'ESV decks may include at most half of a book: Jude has 25 verses, so at most 12; this deck shows 13.'
		]);
	});
});

describe('esvQuery', () => {
	it('joins runs of verses within a chapter, in id order', () => {
		expect(esvQuery(needed('John 1:51-2:2', 'Psalm 3:1', 'John 2:5'))).toEqual([
			'19003001,43001051,43002001-43002002,43002005'
		]);
		expect(esvQuery([])).toEqual([]);
	});

	it('starts a new query before one would pass the length limit', () => {
		const verses = [1, 3, 5, 7, 9];
		const ids = Array.from({ length: 60 }, (_, c) =>
			verses.map((verse) => esvId({ book: 'PSA', chapter: c + 5, verse }))
		).flat();
		const queries = esvQuery(ids);
		expect(queries).toHaveLength(2);
		expect(queries[0].length).toBeLessThanOrEqual(ESV_MAX_QUERY_LENGTH);
		expect(queries.join(',').split(',').map(Number)).toEqual(ids);
	});
});

describe('esvBooks', () => {
	it('puts the verses in their chapters, leaving out those the ESV omits', () => {
		const verse = { v: 16, lines: [] };
		expect(
			esvBooks([
				[43003016, verse],
				[40017021, null]
			])
		).toEqual({
			JHN: { book: 'JHN', translation: 'esv', chapters: [, , [verse]] } // eslint-disable-line no-sparse-arrays
		});
	});
});

describe('parseEsvResponse', () => {
	it('reads a psalm: superscription as title, poetry indents, Selah on its own line, stanzas', () => {
		const text = parse(
			[[19003001, 19003003]],
			[
				'A Song of Asaph, when he sang by the river.\n\n' +
					'    [1] O Lord, how bright are the hills!\n' +
					'        Bright are the hills before me;\n' +
					'    [2] the hills are saying of my heart,\n' +
					'        “There is a song for him in the morning.” Selah\n' +
					'    \n' +
					'    \n' +
					'    [3] But you, O Lord, are a lamp beside me,\n' +
					'        my light, and the keeper of my path.\n' +
					'    \n\n'
			]
		);
		expect(text).toEqual({
			19003001: {
				v: 1,
				title: 'A Song of Asaph, when he sang by the river.',
				lines: [
					{ text: 'O Lord, how bright are the hills!', indent: 0, paragraph: true },
					{ text: 'Bright are the hills before me;', indent: 1 }
				]
			},
			19003002: {
				v: 2,
				lines: [
					{ text: 'the hills are saying of my heart,', indent: 0 },
					{ text: '“There is a song for him in the morning.”', indent: 1 },
					{ text: 'Selah', indent: 0, selah: true }
				]
			},
			19003003: {
				v: 3,
				lines: [
					{ text: 'But you, O Lord, are a lamp beside me,', indent: 0, paragraph: true },
					{ text: 'my light, and the keeper of my path.', indent: 1 }
				]
			}
		});
	});

	it('reads prose: several verses on a paragraph line, each its own line', () => {
		const text = parse(
			[[43001001, 43001003]],
			[
				'  [1] At the start was the Song, and the Song was sung. [2] It was sung at the start.\n\n  [3] All things were sung.\n\n'
			]
		);
		expect(text).toEqual({
			43001001: {
				v: 1,
				lines: [
					{ text: 'At the start was the Song, and the Song was sung.', indent: 0, paragraph: true }
				]
			},
			43001002: { v: 2, lines: [{ text: 'It was sung at the start.', indent: 0 }] },
			43001003: { v: 3, lines: [{ text: 'All things were sung.', indent: 0, paragraph: true }] }
		});
	});

	it('does not mark a passage that starts mid-chapter as a new paragraph', () => {
		const text = parse(
			[[40017020, 40017022]],
			['  [20] He spoke to them.\n\n  [22] As they walked on,\n\n']
		);
		expect(text).toEqual({
			40017020: { v: 20, lines: [{ text: 'He spoke to them.', indent: 0 }] },
			40017022: { v: 22, lines: [{ text: 'As they walked on,', indent: 0, paragraph: true }] }
		});
	});

	it('moves to the next chapter when the verse number starts again', () => {
		const text = parse(
			[[43001051, 43002002]],
			[
				'  [51] And he said, “You will see.”\n\n  [1] On the third day there was a feast. [2] They came too.\n\n'
			]
		);
		expect(Object.keys(text).map(Number)).toEqual([43001051, 43002001, 43002002]);
		expect(text[43002001].lines[0]).toEqual({
			text: 'On the third day there was a feast.',
			indent: 0,
			paragraph: true
		});
	});

	it('keeps an unmarked paragraph with the verse before it, and a verse starting mid-line', () => {
		const text = parse(
			[[57001001, 57001003]],
			[
				'  [1] Tobit, a worker of wood, and Ezra our friend,\n\n' +
					'  To Dorcas our dear fellow sailor [2] and Lydia our sister:\n\n' +
					'  [3] Peace to you.\n\n'
			]
		);
		expect(text).toEqual({
			57001001: {
				v: 1,
				lines: [
					{ text: 'Tobit, a worker of wood, and Ezra our friend,', indent: 0, paragraph: true },
					{ text: 'To Dorcas our dear fellow sailor', indent: 0, paragraph: true }
				]
			},
			57001002: { v: 2, lines: [{ text: 'and Lydia our sister:', indent: 0 }] },
			57001003: { v: 3, lines: [{ text: 'Peace to you.', indent: 0, paragraph: true }] }
		});
	});

	it('keeps unmarked poetry lines with their verse, at their indent', () => {
		const text = parse(
			[[23053004, 23053005]],
			[
				'    [4] Surely he has lifted our loads\n' +
					'        and carried our bags;\n' +
					'    yet we thought him idle,\n' +
					'        resting by the road, and asleep.\n' +
					'    [5] But he was walking ahead,\n' +
					'            far ahead.\n' +
					'    \n\n'
			]
		);
		expect(text[23053004].lines.map((l) => [l.indent, l.text])).toEqual([
			[0, 'Surely he has lifted our loads'],
			[1, 'and carried our bags;'],
			[0, 'yet we thought him idle,'],
			[1, 'resting by the road, and asleep.']
		]);
		expect(text[23053005].lines.map((l) => l.indent)).toEqual([0, 2]);
	});

	it('sets the far-right "declares" and doxology lines at indent 2', () => {
		const text = parse(
			[[24001008, 24001008]],
			[
				'    [8] Do not fear the wind,\n    for I am with you,\n' +
					' '.repeat(44) +
					'says the keeper.”\n    \n\n'
			]
		);
		expect(text[24001008].lines.map((l) => [l.indent, l.text])).toEqual([
			[0, 'Do not fear the wind,'],
			[0, 'for I am with you,'],
			[2, 'says the keeper.”']
		]);
	});

	it('keeps a Selah after other words on the line, and a superscription mid-passage', () => {
		const text = parse(
			[[19003008, 19004001]],
			[
				'    [8] Rest belongs to the Lord;\n' +
					'        the snares of the field. Higgaion. Selah\n' +
					'    \n    \n' +
					'    To the singer: with flutes. A Song of Asaph.\n\n' +
					'    [1] Hear me when I sing!\n' +
					'    \n\n'
			]
		);
		expect(text[19003008].lines).toEqual([
			{ text: 'Rest belongs to the Lord;', indent: 0 },
			{ text: 'the snares of the field. Higgaion.', indent: 1 },
			{ text: 'Selah', indent: 0, selah: true }
		]);
		expect(text[19004001]).toEqual({
			v: 1,
			title: 'To the singer: with flutes. A Song of Asaph.',
			lines: [{ text: 'Hear me when I sing!', indent: 0, paragraph: true }]
		});
	});

	it('drops headings that are not superscriptions: acrostic letters and textual notes', () => {
		const text = parse(
			[
				[19119001, 19119002],
				[19119008, 19119009],
				[41016008, 41016009]
			],
			[
				'Aleph\n\n    [1] Happy are those who walk,\n    [2] Happy are those who run,\n    \n\n',
				'    [8] I will keep walking;\n    \n    \n    Beth\n\n    [9] How shall a child walk?\n    \n\n',
				'  [8] They ran from the field.\n\n[Some old copies stop at 16:8.]\n\n  [[[9] Now when the day came, he spoke.\n\n'
			]
		);
		expect(text[19119001]).toEqual({
			v: 1,
			lines: [{ text: 'Happy are those who walk,', indent: 0, paragraph: true }]
		});
		expect(text[19119008].lines).toEqual([{ text: 'I will keep walking;', indent: 0 }]);
		expect(text[19119009]).toEqual({
			v: 9,
			lines: [{ text: 'How shall a child walk?', indent: 0, paragraph: true }]
		});
		// The double bracket that opens a disputed passage belongs to the verse after it.
		expect(text[41016008].lines).toEqual([{ text: 'They ran from the field.', indent: 0 }]);
		expect(text[41016009].lines).toEqual([
			{ text: '[[Now when the day came, he spoke.', indent: 0, paragraph: true }
		]);
	});

	it('keeps a prose verse that goes on as poetry together', () => {
		const text = parse(
			[[23006003, 23006003]],
			[
				'  [3] And one called out and said:\n\n    “Sing, sing, sing to the Lord;\n    all the hills are glad!”\n    \n\n'
			]
		);
		expect(text[23006003].lines).toEqual([
			{ text: 'And one called out and said:', indent: 0 },
			{ text: '“Sing, sing, sing to the Lord;', indent: 0, paragraph: true },
			{ text: 'all the hills are glad!”', indent: 0 }
		]);
	});

	it('keeps prose that resumes inside a verse after a quoted poem', () => {
		const text = parse(
			[[58001005, 58001006]],
			[
				'  [5] For to which one did he ever say,\n\n' +
					'    “You are my friend,\n        today I have found you”?\n    \n' +
					'      Or again,\n\n' +
					'    “I will be a lamp to him,\n        and he shall be a light to me”?\n    \n' +
					'  [6] And again he says,\n\n'
			]
		);
		expect(text[58001005].lines.map((l) => [l.indent, l.text])).toEqual([
			[0, 'For to which one did he ever say,'],
			[0, '“You are my friend,'],
			[1, 'today I have found you”?'],
			[0, 'Or again,'],
			[0, '“I will be a lamp to him,'],
			[1, 'and he shall be a light to me”?']
		]);
		expect(text[58001005].lines[3].paragraph).toBe(true);
	});

	it('keeps an unmarked one-line paragraph that is not followed by a verse marker', () => {
		const text = parse(
			[[19003001, 19003001]],
			['    [1] Sing to the hills,\n    \n    and to the sea.\n\n']
		);
		expect(text[19003001].lines.map((l) => l.text)).toEqual([
			'Sing to the hills,',
			'and to the sea.'
		]);
	});
});
