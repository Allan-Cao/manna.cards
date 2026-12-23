import { describe, expect, it } from 'vitest';
import { CATECHISMS, defaultQuestionList, RETIRED_CATECHISMS, withArticle } from './catechisms.ts';
import { parseQuestionList } from './list.ts';

describe('defaultQuestionList', () => {
	it('is one range, or a range under each section heading', () => {
		expect(defaultQuestionList('wsc')).toBe('1-107');
		expect(defaultQuestionList('hsc')).toBe(
			"# Introduction\n1\n# The Misery of Man\n2-13\n# Man's Deliverance\n14-63\n# Gratitude to God\n64-74"
		);
	});

	it.each(Object.values(CATECHISMS))(
		'asks every question of the $name in order',
		({ id, count }) => {
			const { groups, errors } = parseQuestionList(defaultQuestionList(id), count);
			expect(errors).toEqual([]);
			expect(groups.flatMap((g) => g.items)).toEqual(
				Array.from({ length: count }, (_, i) => i + 1)
			);
		}
	);
});

it('never reuses the id of a retired catechism: its cards are still in Anki', () => {
	expect(Object.keys(CATECHISMS).filter((id) => id in RETIRED_CATECHISMS)).toEqual([]);
});

it.each([
	['Heidelberg Catechism', 'the Heidelberg Catechism', 'The Heidelberg Catechism'],
	['The Baptist Catechism', 'The Baptist Catechism', 'The Baptist Catechism']
])('writes %s with one article', (name, inside, first) => {
	expect([withArticle(name), withArticle(name, true)]).toEqual([inside, first]);
});
