import { CATECHISMS } from '#lib/core/catechisms.ts';
import { countItems } from '#lib/core/list.ts';
import type { DeckDefinition } from '#lib/core/model.ts';
import { TRANSLATIONS } from '#lib/core/translations.ts';

/** "1 card", "3 cards". */
export function count(n: number, noun: string): string {
	return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

/** A deck's text and size, such as ["BSB", "5 passages"]. */
export function describeDeck(def: DeckDefinition): [text: string, size: string] {
	const n = countItems(def);
	return def.catechism
		? [CATECHISMS[def.catechism].short, count(n, 'question')]
		: [TRANSLATIONS[def.translation].short, count(n, 'passage')];
}

export function message(e: unknown): string {
	return e instanceof Error ? e.message : String(e);
}
