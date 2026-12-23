/**
 * Parses a deck's list text: one passage or question range per line, `#` lines start a group.
 * Invalid lines become errors with 1-based line numbers; parsing carries on past them.
 */

import { CATECHISMS } from './catechisms.ts';
import type { DeckDefinition, Group, ListError, Reference, Versification } from './model.ts';
import { DASHES, parseReference } from './refs.ts';
import { versificationFor } from './versification.ts';

interface List<T> {
	/** Never empty: a heading with nothing under it is dropped. */
	groups: Group<T>[];
	errors: ListError[];
}

function parseLines<T extends { label: string }>(text: string, parse: (line: string) => T) {
	const groups: Group<T>[] = [{ heading: null, items: [] }];
	const errors: ListError[] = [];
	const seen = new Map<string, number>(); // label -> line it first appeared on

	text.split(/\r?\n/).forEach((raw, i) => {
		const input = raw.trim();
		const line = i + 1;
		if (input.startsWith('#')) {
			groups.push({ heading: input.replace(/^#+/, '').trim(), items: [] });
		} else if (input) {
			try {
				const item = parse(input);
				const first = seen.get(item.label);
				if (first) throw new Error(`${item.label} is already listed on line ${first}`);
				seen.set(item.label, line);
				groups.at(-1)!.items.push(item);
			} catch (e) {
				errors.push({ line, input, message: (e as Error).message });
			}
		}
	});
	return { groups: groups.filter((g) => g.items.length), errors };
}

export function parseList(text: string, versification: Versification): List<Reference> {
	return parseLines(text, (line) => parseReference(line, versification));
}

/**
 * Question numbers and ranges, 1 to `count`: `5`, `1-10`, `Q5`, `Q. 1-10`, `1, 3, 5-7`. A question
 * asked already is left out.
 */
export function parseQuestionList(text: string, count: number): List<number> {
	const { groups, errors } = parseLines(text, (line) => parseQuestions(line, count));
	const asked = new Set<number>();
	const numbers = groups.map(({ heading, items }) => {
		const fresh = new Set(items.flatMap((line) => line.numbers).filter((n) => !asked.has(n)));
		for (const n of fresh) asked.add(n);
		return { heading, items: [...fresh] };
	});
	return { groups: numbers.filter((g) => g.items.length), errors };
}

const QUESTIONS = /^(?:q\.?)?\s*(\d+)(?:\s*-\s*(?:q\.?)?\s*(\d+))?$/i;

function parseQuestions(line: string, count: number): { label: string; numbers: number[] } {
	const labels: string[] = [];
	const numbers: number[] = [];
	for (const item of line.replace(DASHES, '-').split(',')) {
		const match = QUESTIONS.exec(item.trim());
		if (!match)
			throw new Error(`Cannot read "${line}". Write a question number or range, such as 5 or 1-10`);
		const first = Number(match[1]);
		const last = Number(match[2] ?? first);
		for (const n of [first, last]) {
			if (n < 1 || n > count)
				throw new Error(`There is no question ${n}: they run from 1 to ${count}`);
		}
		if (last < first) throw new Error(`The range ${first}-${last} runs backwards`);
		labels.push(first === last ? `${first}` : `${first}-${last}`);
		for (let n = first; n <= last; n++) numbers.push(n);
	}
	return { label: `Q${labels.join(', ')}`, numbers };
}

/** How many passages, or questions in a catechism deck, the list holds. Invalid lines do not count. */
export function countItems({ list, catechism, translation }: DeckDefinition): number {
	const { groups }: List<unknown> = catechism
		? parseQuestionList(list, CATECHISMS[catechism].count)
		: parseList(list, versificationFor(translation));
	return groups.reduce((n, g) => n + g.items.length, 0);
}
