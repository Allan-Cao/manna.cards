/**
 * Splits a verse or catechism answer into the parts that cards ask for: 2 or 3 for a long one, at
 * its strongest punctuation, unless the user saved breaks.
 *
 * Words are the lines' texts split on whitespace, numbered from 0 across the whole text.
 * Selah lines are not counted, never start a part, and stay with the part before them.
 */

import type { Break, Line } from './model.ts';

/** A text with more words than this is split. About what can be recited from one prompt. */
export const MAX_WORDS = 30;
const MAX_PARTS = 3;
/** So that no card asks for a fragment. */
export const MIN_PART_WORDS = 10;
/**
 * A split whose parts all stay within this beats any that does not, even at weaker punctuation: a
 * 10 / 40 split at a period is worse to learn than 25 / 25 at a comma. 35 worked best on the whole
 * Bible text (scripts/split-report.ts).
 */
export const SOFT_MAX_PART_WORDS = 35;

interface Word {
	text: string;
	/** Index of its line. */
	line: number;
}

function countedWords(lines: Line[]): Word[] {
	const words: Word[] = [];
	lines.forEach((line, i) => {
		if (line.selah) return;
		for (const text of line.text.split(/\s+/)) if (text) words.push({ text, line: i });
	});
	return words;
}

/** The counted words; `Break.after` indexes into this. */
export function verseWords(lines: Line[]): string[] {
	return countedWords(lines).map((w) => w.text);
}

/** Adds a break after word `after`, or removes the one there. Kept in word order. */
export function toggleBreak(lines: Line[], breaks: Break[], after: number): Break[] {
	if (breaks.some((b) => b.after === after)) return breaks.filter((b) => b.after !== after);
	return [...breaks, { after, word: verseWords(lines)[after] }].sort((a, b) => a.after - b.after);
}

/** How good a place it is to break after word `i`: 4 line end, 3 . ? !, 2 ; : —, 1 comma, 0 none. */
function strength(words: Word[], i: number): number {
	if (words[i + 1].line !== words[i].line) return 4;
	const text = words[i].text.replace(/["'”’)\]»]+$/, ''); // `faith.”` counts as a period
	if (/[.?!]$/.test(text)) return 3;
	if (/[;:—]$/.test(text)) return 2;
	if (/,$/.test(text)) return 1;
	return 0;
}

interface Candidate {
	after: number;
	strength: number;
}

function autoBreaks(words: Word[]): Break[] {
	if (words.length <= MAX_WORDS) return [];

	const candidates: Candidate[] = [];
	for (let after = 0; after < words.length - 1; after++) {
		const s = strength(words, after);
		if (s > 0) candidates.push({ after, strength: s });
	}

	const split = (parts: number) => bestSplit(candidates, parts - 1, words.length);
	const target = Math.min(MAX_PARTS, Math.ceil(words.length / MAX_WORDS));
	let best = split(target);
	// One more part, within MAX_PARTS, when only that keeps every part within the soft cap.
	if (!best?.fits && target < MAX_PARTS) {
		const more = split(target + 1);
		if (more?.fits) best = more;
	}
	// Fewer parts when the target number has no valid split.
	for (let parts = target - 1; !best && parts > 1; parts--) best = split(parts);
	return best ? best.breaks.map(({ after }) => ({ after, word: words[after].text })) : [];
}

/**
 * Every part at least MIN_PART_WORDS. Then, in order: all parts within SOFT_MAX_PART_WORDS,
 * highest total strength, closest to even (smallest sum of squared part sizes).
 */
function bestSplit(
	candidates: Candidate[],
	count: number,
	total: number
): { breaks: Candidate[]; fits: boolean } | null {
	let best: Candidate[] | null = null;
	let bestScore: number[] = [];
	for (const combo of combinations(candidates, count)) {
		const sizes = partSizes(
			combo.map((c) => c.after),
			total
		);
		if (sizes.some((size) => size < MIN_PART_WORDS)) continue;
		const score = [
			sizes.every((size) => size <= SOFT_MAX_PART_WORDS) ? 1 : 0,
			combo.reduce((sum, c) => sum + c.strength, 0),
			-sizes.reduce((sum, size) => sum + size * size, 0)
		];
		if (!best || isBetter(score, bestScore)) [best, bestScore] = [combo, score];
	}
	return best && { breaks: best, fits: bestScore[0] === 1 };
}

/** Compares scores position by position; the first difference decides. */
function isBetter(a: number[], b: number[]): boolean {
	const i = a.findIndex((x, j) => x !== b[j]);
	return i >= 0 && a[i] > b[i];
}

/** Every way to pick `count` items, keeping their order. */
function combinations<T>(items: T[], count: number): T[][] {
	if (count === 0) return [[]];
	return items.flatMap((item, i) =>
		combinations(items.slice(i + 1), count - 1).map((rest) => [item, ...rest])
	);
}

/** Word counts of the parts made by breaking after each (ascending) position. */
function partSizes(afters: number[], total: number): number[] {
	const ends = [...afters.map((a) => a + 1), total];
	return ends.map((end, i) => end - (i === 0 ? 0 : ends[i - 1]));
}

/**
 * `saved` undefined: automatic breaks. Empty: one part. Otherwise the saved breaks, unless any of
 * them no longer matches the text: then `stale` is true and the automatic ones are used.
 * `breaks` are the ones in use. No lines give no parts.
 */
export function splitLines(
	lines: Line[],
	saved?: Break[]
): { parts: Line[][]; stale: boolean; breaks: Break[] } {
	const words = countedWords(lines);
	// The last word is no place to break. Positions come from share links, so they may be anything.
	const fits = (b: Break) => b.after < words.length - 1 && words[b.after]?.text === b.word;
	const stale = saved !== undefined && !saved.every(fits);
	const breaks = saved === undefined || stale ? autoBreaks(words) : saved;
	return { parts: cut(lines, new Set(breaks.map((b) => b.after))), stale, breaks };
}

/** Groups the lines into parts, splitting a line in two where a break falls inside it. */
function cut(lines: Line[], breaks: Set<number>): Line[][] {
	if (lines.length === 0) return [];
	const parts: Line[][] = [[]];
	let word = 0;
	let pending = false; // a break fell at the end of the previous counted line
	for (const line of lines) {
		if (line.selah) {
			parts[parts.length - 1].push(line);
			continue;
		}
		if (pending) parts.push([]);
		pending = false;

		const tokens = [...line.text.matchAll(/\S+/g)];
		let start = 0; // where the current piece of this line begins
		tokens.forEach((token, j) => {
			if (!breaks.has(word++)) return;
			if (j === tokens.length - 1) {
				pending = true;
				return;
			}
			const text = line.text.slice(start, token.index + token[0].length);
			parts[parts.length - 1].push(piece(line, text, start === 0));
			parts.push([]);
			start = tokens[j + 1].index;
		});
		parts[parts.length - 1].push(start === 0 ? line : piece(line, line.text.slice(start), false));
	}
	return parts;
}

/** Part of a split line. Only the first piece keeps `paragraph`. */
function piece(line: Line, text: string, first: boolean): Line {
	return first && line.paragraph
		? { text, indent: line.indent, paragraph: true }
		: { text, indent: line.indent };
}
