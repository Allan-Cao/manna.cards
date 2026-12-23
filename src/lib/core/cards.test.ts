import { describe, expect, it } from 'vitest';
import { makeNotes, planPassages, planQuestions, type Item } from './cards.ts';
import type { CatechismText } from './catechisms.ts';
import { parseList, parseQuestionList } from './list.ts';
import type { BookText, DeckDefinition, Line, StoredVerse } from './model.ts';
import { versificationFor } from './versification.ts';

const deck = (extra: Partial<DeckDefinition> = {}): DeckDefinition => ({
	v: 1,
	id: 'k3x9',
	name: 'Test deck',
	translation: 'bsb',
	list: '',
	breaks: {},
	revision: 1,
	...extra
});

const book = (id: string, chapters: Record<number, Record<number, string>>): BookText => {
	const text: StoredVerse[][] = [];
	for (const [c, verses] of Object.entries(chapters)) {
		text[Number(c) - 1] = Object.entries(verses).map(([v, text]) => ({
			v: Number(v),
			lines: [{ text, indent: 0 }]
		}));
	}
	return { book: id, translation: 'bsb', chapters: text };
};
const long = {
	first:
		'The Son is the radiance of God’s glory and the exact representation of His nature, upholding all things by His powerful word.',
	second:
		'After He had provided purification for sins, He sat down at the right hand of the Majesty on high.'
};
const BOOKS: Record<string, BookText> = {
	JHN: book('JHN', {
		3: {
			16: 'For God so loved the world,',
			17: 'For God did not send His Son',
			18: 'a < b & c > d'
		}
	}),
	HEB: book('HEB', {
		1: { 2: 'But in these last days', 3: `${long.first} ${long.second}`, 4: 'So He became' }
	}),
	MAT: book('MAT', { 17: { 20: 'Because you have so little faith.', 22: 'When they gathered' } }),
	JUD: book('JUD', { 1: { 1: 'Jude, a servant', 2: 'Mercy, peace' } }),
	PSA: book('PSA', {
		2: { 12: 'Kiss the Son.' },
		3: { 1: 'O LORD, how many are my foes!', 2: 'Many say,' }
	})
};
BOOKS.PSA.chapters[2][0].title = 'A Psalm of David.';
BOOKS.PSA.chapters[2][1].lines.push({ text: 'Selah', indent: 0, selah: true });
BOOKS.PSA.chapters[2].push(
	{ v: 3, lines: [{ text: 'Selah', indent: 0, selah: true }] },
	{ v: 4, lines: [{ text: 'To the LORD I cry aloud,', indent: 0 }] }
);

const plan = (list: string, extra?: Partial<DeckDefinition>) => {
	const versification = versificationFor('bsb');
	return planPassages(deck(extra), parseList(list, versification).groups, BOOKS, versification);
};
const items = (list: string, extra?: Partial<DeckDefinition>): Item[] =>
	plan(list, extra)
		.flatMap((g) => g.items)
		.flatMap((section) => section.items);
const cards = (list: string, extra?: Partial<DeckDefinition>) =>
	items(list, extra).flatMap((item) => item.cards);
const texts = (lines?: Line[]) => lines?.map((line) => line.text).join(' ');
/** Each card's reference and lead-in, as [reference, verse number, text]. */
const leads = (list: string) =>
	cards(list).map((c) => [c.reference, c.lead?.verseNumber, texts(c.lead?.lines)]);

describe('planPassages', () => {
	it('gives each passage under its heading, with a card per verse', () => {
		const groups = plan('Hebrews 1:4\n# Gospel\nJohn 3:16-17\nJude 1:1-2');
		expect(
			groups.map((g) => [g.heading, g.items.map((s) => [s.label, s.items.map((i) => i.label)])])
		).toEqual([
			[null, [['Hebrews 1:4', ['Hebrews 1:4']]]],
			[
				'Gospel',
				[
					['John 3:16-17', ['John 3:16', 'John 3:17']],
					['Jude 1-2', ['Jude 1:1', 'Jude 2']]
				]
			]
		]);
	});

	it('leads in with the part before, within one range', () => {
		expect(leads('Hebrews 1:2-4\nJohn 3:16, 18')).toEqual([
			['Hebrews 1:2', undefined, undefined],
			['Hebrews 1:3 (1/2)', 2, 'But in these last days'],
			['Hebrews 1:3 (2/2)', 3, long.first],
			['Hebrews 1:4', undefined, long.second],
			['John 3:16', undefined, undefined],
			['John 3:18', undefined, undefined]
		]);
	});

	it('leads in with a psalm title rather than the psalm before, and never with Selah', () => {
		expect(leads('Psalm 2:12-3:4')).toEqual([
			['Psalm 2:12', undefined, undefined],
			['Psalm 3:1', undefined, 'A Psalm of David.'],
			['Psalm 3:2', 1, 'O LORD, how many are my foes!'],
			['Psalm 3:3', 2, 'Many say,'],
			['Psalm 3:4', undefined, undefined]
		]);
	});

	it('makes no card for an omitted verse, and leads in to the next with nothing', () => {
		expect(items('Matthew 17:20-22').map((i) => i.skipped)).toEqual([
			undefined,
			'omitted',
			undefined
		]);
		expect(leads('Matthew 17:20-22')).toEqual([
			['Matthew 17:20', undefined, undefined],
			['Matthew 17:22', undefined, undefined]
		]);
	});

	it('asks a verse only the first time it is listed, but still leads in with it', () => {
		expect(items('John 3:16\nJohn 3:16-17').map((i) => i.skipped)).toEqual([
			undefined,
			'repeated',
			undefined
		]);
		expect(leads('John 3:16\nJohn 3:16-17')[1]).toEqual([
			'John 3:17',
			16,
			'For God so loved the world,'
		]);
	});

	it('uses the breaks saved for a verse, or says that they are stale', () => {
		const state = (breaks: DeckDefinition['breaks']) => {
			const [item] = items('Hebrews 1:3', { breaks });
			return [item.saved, item.stale, item.cards.length];
		};
		expect(state({})).toEqual([false, false, 2]);
		expect(state({ 'HEB.1.3': [] })).toEqual([true, false, 1]);
		expect(state({ 'HEB.1.3': [{ after: 1, word: 'Son' }] })).toEqual([true, false, 2]);
		expect(state({ 'HEB.1.3': [{ after: 1, word: 'nope' }] })).toEqual([false, true, 2]);
	});

	it('derives GUIDs from deck, translation, verse and part alone', () => {
		const guids = (list: string, extra?: Partial<DeckDefinition>) =>
			cards(list, extra).map((c) => c.guid);
		const both = ['bm1:k3x9:bsb:HEB.1.3:0', 'bm1:k3x9:bsb:HEB.1.3:1'];
		expect(guids('Hebrews 1:3')).toEqual(both);
		expect(guids('John 3:16\nHebrews 1:2-4', { name: 'New', revision: 9 }).slice(2, 4)).toEqual(
			both
		);
		expect(guids('Hebrews 1:3', { breaks: { 'HEB.1.3': [] } })).toEqual([both[0]]);
		expect(guids('John 3:16', { id: 'other', translation: 'kjv' })).toEqual([
			'bm1:other:kjv:JHN.3.16:0'
		]);
	});
});

const WSC: CatechismText = {
	id: 'wsc',
	source: 'test',
	questions: [
		{
			n: 1,
			q: 'What is "the" chief end of man?',
			a: 'Man’s chief end is\n\nto glorify God.',
			proofs: ['1 Corinthians 10:31', 'Psalm 73:25–28']
		},
		{ n: 2, q: 'What rule?', a: `${long.first} ${long.second}`, proofs: [] }
	]
};
const questions = (list: string, breaks: DeckDefinition['breaks'] = {}) =>
	planQuestions(deck({ catechism: 'wsc', breaks }), 'wsc', parseQuestionList(list, 2).groups, WSC);

describe('planQuestions', () => {
	it('gives each question as a section of its own, in list order', () => {
		const groups = questions('2\n# End\n1');
		expect(groups.map((g) => [g.heading, g.items.map((s) => s.label)])).toEqual([
			[null, ['WSC 2']],
			['End', ['WSC 1']]
		]);
		expect(groups[1].items[0].items[0]).toMatchObject({
			key: 'wsc:1',
			label: 'WSC 1',
			proofs: ['1 Corinthians 10:31', 'Psalm 73:25–28']
		});
	});

	it('splits a long answer, with breaks saved under the question', () => {
		const [item] = questions('2')[0].items[0].items;
		expect(item.cards.map((c) => c.reference)).toEqual(['WSC 2 (1/2)', 'WSC 2 (2/2)']);
		const [whole] = questions('2', { 'wsc:2': [] })[0].items[0].items;
		expect(whole).toMatchObject({ saved: true, cards: [{ reference: 'WSC 2' }] });
	});

	it('gives the first part the GUID the question had before answers were split', () => {
		expect(makeNotes(questions('1-2')).map((n) => n.guid)).toEqual([
			'bm1:k3x9:cat:wsc:1',
			'bm1:k3x9:cat:wsc:2',
			'bm1:k3x9:cat:wsc:2:1'
		]);
	});
});

describe('makeNotes', () => {
	const line = (text: string, classes = 'line') => `<div class="${classes}">${text}</div>`;

	it('renders a verse, its lead-in, hint and source, escaped', () => {
		expect(makeNotes(plan('John 3:17-18'))[1].fields).toEqual({
			Reference: 'John 3:18',
			Context: line('<span class="vn">17</span>For God did not send His Son'),
			Answer: line('<span class="vn">18</span>a &lt; b &amp; c &gt; d'),
			Hint: line('a &lt; b &amp; c &gt; d'),
			Info: 'John 3:17-18 · BSB'
		});
		expect(makeNotes(plan('Psalm 3:1'))[0].fields.Context).toBe(
			line('A Psalm of David.', 'line title')
		);
	});

	it('links a translation that has a site', () => {
		expect(makeNotes(plan('John 3:16', { translation: 'lsv' }))[0].fields.Info).toBe(
			'John 3:16 · <a href="https://lsvbible.com">LSV</a>'
		);
	});

	it('renders a question as the lead-in, followed by the part before', () => {
		const [first, , second] = makeNotes(questions('1-2'));
		expect(first.fields).toEqual({
			Reference: 'WSC 1',
			Context: line('What is &quot;the&quot; chief end of man?'),
			Answer: line('Man’s chief end is') + line('to glorify God.', 'line para'),
			Hint: line('M c e i') + line('t g G.', 'line para'),
			Info: '1 Corinthians 10:31; Psalm 73:25–28 · Westminster Shorter Catechism'
		});
		expect(second.fields).toMatchObject({
			Context: line('What rule?') + line(long.first, 'line para'),
			Answer: line(long.second),
			Info: 'Westminster Shorter Catechism'
		});
	});
});
