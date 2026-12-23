import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { countItems, parseList, parseQuestionList } from './list.ts';
import type { DeckDefinition, Reference } from './model.ts';
import { versificationFor } from './versification.ts';

const bsb = versificationFor('bsb');

const passages = (text: string) => {
	const { groups, errors } = parseList(text, bsb);
	return {
		groups: groups.map((g) => [g.heading, g.items.map((ref) => ref.label)]),
		errors: errors.map((e) => e.line)
	};
};
const questions = (text: string) => {
	const { groups, errors } = parseQuestionList(text, 107);
	return { groups: groups.map((g) => [g.heading, g.items]), errors: errors.map((e) => e.line) };
};

describe('parseList', () => {
	it.each([
		['empty text', '', [], []],
		['only headings', '# A\n# B', [], []],
		[
			'normalized labels, spaces, blank lines and CRLF',
			'\n  ps 23  \r\n\n1jn 1.9\r\n',
			[[null, ['Psalm 23', '1 John 1:9']]],
			[]
		],
		[
			'headings however they are typed, empty ones dropped',
			'Psalm 23\n#Gospel \nJohn 3:16\n# Empty\n##  Love\nJohn 13:34',
			[
				[null, ['Psalm 23']],
				['Gospel', ['John 3:16']],
				['Love', ['John 13:34']]
			],
			[]
		],
		[
			'mistakes, which do not stop the lines after them',
			'\nJohn 3:16\nbogus\n# Bad\nJohn 99:1\n# Good\nPsalm 23',
			[
				[null, ['John 3:16']],
				['Good', ['Psalm 23']]
			],
			[3, 5]
		],
		[
			'the same passage again, however it is written or grouped',
			'# A\nPsalm 23\n# B\nps 23\nPsalm 23:1-6',
			[['A', ['Psalm 23']]],
			[4, 5]
		],
		[
			'overlapping passages, which are not duplicates',
			'John 3:16\nJohn 3:16-17',
			[[null, ['John 3:16', 'John 3:16-17']]],
			[]
		]
	])('%s', (_, text, groups, errors) => {
		expect(passages(text)).toEqual({ groups, errors });
	});

	it('gives the trimmed line and a message with each error', () => {
		expect(parseList('John 3:16\n Hezekiah 1:1 \nJn 3:16', bsb).errors).toEqual([
			{ line: 2, input: 'Hezekiah 1:1', message: 'Unknown book "Hezekiah"' },
			{ line: 3, input: 'Jn 3:16', message: 'John 3:16 is already listed on line 1' }
		]);
	});
});

describe('parseQuestionList', () => {
	it.each([
		['numbers and ranges', '5\nQ7\nq 8\nQ. 9\n1-3', [5, 7, 8, 9, 1, 2, 3]],
		['several on one line', '1, 3,5-7\nQ. 9, Q10', [1, 3, 5, 6, 7, 9, 10]],
		['a question repeated on one line once', '1-3, 2, 4', [1, 2, 3, 4]],
		[
			'every form of a range',
			'Q10-12\nQ20-Q21\n30–31\n 40 — 41 \n50−51\n4-4',
			[10, 11, 12, 20, 21, 30, 31, 40, 41, 50, 51, 4]
		],
		['a question asked by an earlier line once', '1-3\n2\n3-4', [1, 2, 3, 4]],
		['the last question', '107', [107]]
	])('reads %s', (_, text, expected) => {
		expect(questions(text)).toEqual({ groups: [[null, expected]], errors: [] });
	});

	it('groups by heading, dropping one whose questions were all asked before', () => {
		expect(questions('1\n# Of God\n4-5\n# Again\n4\n# Of man\n10').groups).toEqual([
			[null, [1]],
			['Of God', [4, 5]],
			['Of man', [10]]
		]);
	});

	it.each([
		['0', 'There is no question 0: they run from 1 to 107'],
		['100-120', 'There is no question 120: they run from 1 to 107'],
		['5-3', 'The range 5-3 runs backwards'],
		['1, 108', 'There is no question 108: they run from 1 to 107'],
		...['Of God', '1.5', '-3', '1,', '3-', 'John 3:16'].map((line) => [
			line,
			`Cannot read "${line}". Write a question number or range, such as 5 or 1-10`
		])
	])('rejects %s', (line, message) => {
		expect(parseQuestionList(line, 107)).toEqual({
			groups: [],
			errors: [{ line: 1, input: line, message }]
		});
	});

	it('reports a line listed twice', () => {
		const message = 'Q1-2, 5 is already listed on line 1';
		expect(parseQuestionList('1-2, 5\nQ1-2,Q5', 107).errors).toEqual([
			{ line: 2, input: 'Q1-2,Q5', message }
		]);
	});
});

describe('countItems', () => {
	const deck = { translation: 'bsb' } as DeckDefinition;

	it('counts the valid passages, or the questions of a catechism deck', () => {
		expect(countItems({ ...deck, list: '# A\nJohn 3:16\nNope 1\n\nPsalm 23' })).toBe(2);
		expect(countItems({ ...deck, catechism: 'wsc', list: '# A\n1-10\n5\nQ12\n200' })).toBe(11);
	});
});

describe('preset lists', () => {
	it.each([
		['ot', 25],
		['nt', 18],
		['romans-road', 5]
	])('%s parses the same in every bundled translation', (file, count) => {
		const text = readFileSync(new URL(`../../../presets/${file}.txt`, import.meta.url), 'utf8');
		for (const translation of ['bsb', 'web', 'kjv', 'lsv'] as const) {
			const { groups, errors } = parseList(text, versificationFor(translation));
			expect(errors).toEqual([]);
			expect(groups.flatMap((g): Reference[] => g.items)).toHaveLength(count);
		}
	});
});
