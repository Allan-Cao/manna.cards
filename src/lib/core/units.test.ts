import { describe, expect, it } from 'vitest';
import type { Break, Line } from './model.ts';
import { splitLines, toggleBreak, verseWords } from './units.ts';

const text = (...texts: string[]): Line[] => texts.map((text) => ({ text, indent: 0 }));
const selah: Line = { text: 'Selah', indent: 0, selah: true };

/** `n` words without punctuation, all different. */
let next = 0;
const words = (n: number) => Array.from({ length: n }, () => `w${next++}`).join(' ');

const breakAfter = (lines: Line[], after: number): Break => ({
	after,
	word: verseWords(lines)[after]
});
const parts = (lines: Line[], saved?: Break[]) =>
	splitLines(lines, saved).parts.map((part) => verseWords(part).join(' '));
const sizes = (...texts: string[]) =>
	splitLines(text(...texts)).parts.map((part) => verseWords(part).length);

const john3_16 = text(
	'For God so loved the world that He gave His one and only Son, that everyone who believes in Him shall not perish but have eternal life.'
);
const hebrews1_3 = text(
	'The Son is the radiance of God’s glory and the exact representation of His nature, upholding all things by His powerful word. After He had provided purification for sins, He sat down at the right hand of the Majesty on high.'
);
const isaiah40_31: Line[] = [
	{
		text: 'But those who wait upon the LORD will renew their strength;',
		indent: 0,
		paragraph: true
	},
	{ text: 'they will mount up with wings like eagles;', indent: 1 },
	{ text: 'they will run and not grow weary,', indent: 1 },
	{ text: 'they will walk and not faint.', indent: 1 }
];
const psalm46_7: Line[] = [
	{ text: 'The LORD of Hosts is with us;', indent: 0 },
	{ text: 'the God of Jacob is our fortress.', indent: 1 },
	selah
];

describe('automatic breaks', () => {
	it.each([
		['30 words stay whole', [`${words(15)}, ${words(15)}`], [30]],
		['31 words split at a comma', [`${words(15)}, ${words(16)}`], [15, 16]],
		['no punctuation: whole', [words(45)], [45]],
		['a break that leaves under 10 words is no break', [`${words(5)}, ${words(35)}`], [40]],
		[
			'so a comma beats a period too near the end',
			[`${words(12)}, ${words(15)}. ${words(5)}`],
			[12, 20]
		],
		['the most even of equal breaks', [`${words(11)}, ${words(9)}, ${words(20)}`], [20, 20]],
		['a period over a more even comma', [`${words(28)}. ${words(2)}, ${words(30)}`], [28, 32]],
		[
			'but not if it leaves a part over 35 words',
			[`${words(10)}. ${words(15)}, ${words(25)}`],
			[25, 25]
		],
		['unless every break does', [`${words(10)}. ${words(2)}, ${words(38)}`], [10, 40]],
		[
			'a third part when only that keeps all under 35',
			[`${words(12)}, ${words(28)}, ${words(12)}`],
			[12, 28, 12]
		],
		['fewer parts than wanted for lack of breaks', [`${words(30)}; ${words(31)}`], [30, 31]],
		['a line end over a period inside a line', [`${words(12)}. ${words(8)}`, words(12)], [20, 12]],
		[
			'never more than 3 parts',
			[Array.from({ length: 6 }, () => words(20)).join('. ')],
			[40, 40, 40]
		],
		['a closing quote after the period', [`${words(10)}, ${words(6)}.” ${words(15)}`], [16, 15]],
		...['?', '!', ';', ':', '—'].map((mark): [string, string[], number[]] => [
			`${mark} is a break`,
			[`${words(16)}${mark} ${words(16)}`],
			[16, 16]
		])
	])('%s', (_, lines, expected) => {
		expect(sizes(...lines)).toEqual(expected);
	});

	it('splits real verses where a reader would pause', () => {
		expect(parts(john3_16)).toHaveLength(1);
		expect(parts(hebrews1_3)[1]).toMatch(/^After He had provided purification/);
		expect(parts(isaiah40_31)[1]).toMatch(/^they will run and not grow weary/);
	});
});

describe('splitLines', () => {
	it('uses saved breaks, in any order, and an empty list as "never split"', () => {
		const saved = [breakAfter(john3_16, 16), breakAfter(john3_16, 5)];
		expect(splitLines(john3_16, saved)).toMatchObject({ stale: false, breaks: saved });
		expect(parts(john3_16, saved)).toEqual([
			'For God so loved the world',
			'that He gave His one and only Son, that everyone who',
			'believes in Him shall not perish but have eternal life.'
		]);
		expect(splitLines(hebrews1_3, [])).toEqual({ parts: [hebrews1_3], stale: false, breaks: [] });
	});

	it.each([
		['the word changed', [{ after: 13, word: 'Son' }]],
		['a position past the end', [{ after: 99, word: 'high.' }]],
		['the last word', [{ after: 40, word: 'high.' }]],
		['a negative position', [{ after: -1, word: 'high.' }]],
		[
			'one good, one bad',
			[
				{ after: 0, word: 'The' },
				{ after: 3, word: 'nope' }
			]
		]
	])('ignores all saved breaks when one is stale: %s', (_, saved) => {
		expect(verseWords(hebrews1_3)).toHaveLength(41);
		expect(splitLines(hebrews1_3, saved)).toEqual({ ...splitLines(hebrews1_3), stale: true });
	});

	it('cuts inside a line and between lines, keeping indents and only the first paragraph mark', () => {
		const [first, second, ...rest] = isaiah40_31;
		const saved = [breakAfter(isaiah40_31, 4), breakAfter(isaiah40_31, 18)];
		expect(splitLines(isaiah40_31, saved).parts).toEqual([
			[{ ...first, text: 'But those who wait upon' }],
			[{ text: 'the LORD will renew their strength;', indent: 0 }, second],
			rest
		]);
	});

	it('does not count Selah, and keeps it with the part before', () => {
		expect(verseWords(psalm46_7)).toHaveLength(14);
		const [a, b] = text(words(16), words(16));
		expect(splitLines([a, selah, b, selah]).parts).toEqual([
			[a, selah],
			[b, selah]
		]);
	});

	it('gives no parts for no lines', () => {
		expect(splitLines([])).toEqual({ parts: [], stale: false, breaks: [] });
	});

	it('puts every word in exactly one part, in order, whatever the breaks', () => {
		// Seeded, so that a failure repeats.
		let seed = 12345;
		const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
		for (const lines of [john3_16, hebrews1_3, isaiah40_31, psalm46_7]) {
			const all = verseWords(lines);
			for (let trial = 0; trial < 50; trial++) {
				const saved = all
					.slice(0, -1)
					.map((word, after) => ({ after, word }))
					.filter(() => random() < 0.15);
				const { parts, stale } = splitLines(lines, saved);
				expect(stale).toBe(false);
				expect(parts).toHaveLength(saved.length + 1);
				expect(parts.flatMap(verseWords)).toEqual(all);
			}
		}
	});
});

describe('toggleBreak', () => {
	it('adds a break in word order, and removes the one there', () => {
		const two = [breakAfter(john3_16, 1), breakAfter(john3_16, 4)];
		expect(toggleBreak(john3_16, [two[1]], 1)).toEqual(two);
		expect(toggleBreak(john3_16, two, 1)).toEqual([two[1]]);
	});
});
