/**
 * Decides every card of a deck. A verse and a catechism question are the same thing here: lines to
 * recite, split into parts, each part asked once by a card that shows a lead-in. The notes and the
 * editor's preview are both made from this plan.
 */

import { CATECHISMS, type CatechismId, type CatechismText } from './catechisms.ts';
import type {
	BookId,
	BookText,
	Break,
	DeckDefinition,
	Group,
	Line,
	NoteSpec,
	Reference,
	Versification
} from './model.ts';
import { verseKey, verseLabel, versesIn } from './refs.ts';
import { escapeHtml, hintLines, renderLines } from './render.ts';
import { TRANSLATIONS } from './translations.ts';
import { splitLines } from './units.ts';

/** Lines, with the verse number they start with if they start a verse. */
export interface Text {
	lines: Line[];
	verseNumber?: number;
}

export interface Card extends Text {
	/** Built from deck id, text and position, never from wording: changing one loses users' progress. */
	guid: string;
	/** e.g. "John 3:16 (1/2)" or "WSC 1". */
	reference: string;
	/** Shown dimmed above the prompt: the previous part, a psalm title, or a catechism question. */
	lead: Text | null;
}

/** A verse, or a catechism question's answer. */
export interface Item {
	/** Unique within the deck, and the key of its saved breaks: "JHN.3.16" or "wsc:12". */
	key: string;
	/** e.g. "John 3:16" or "WSC 12". */
	label: string;
	lines: Line[];
	/** The breaks in use, saved or automatic. */
	breaks: Break[];
	/** The breaks in use are ones the user saved. */
	saved: boolean;
	/** The user's breaks no longer match the text, so automatic ones are in use. */
	stale: boolean;
	cards: Card[];
	/** Why it has no cards: the translation omits the verse, or an earlier passage asks it. */
	skipped?: 'omitted' | 'repeated';
	/** HTML shown under the answer. */
	info: string;
	proofs?: string[];
}

/** One entry of the list: a passage and its verses, or a single question. */
export interface Section {
	label: string;
	items: Item[];
}

/** `leadIn` is given the card before it in the same item, undefined for the first part. */
function planItem(
	{ verseNumber, ...item }: Pick<Item, 'key' | 'label' | 'info' | 'proofs'> & Text,
	saved: Break[] | undefined,
	guid: (part: number) => string,
	leadIn: (before: Card | undefined) => Text | null
): Item {
	const { parts, stale, breaks } = splitLines(item.lines, saved);
	const cards: Card[] = [];
	parts.forEach((lines, i) => {
		cards.push({
			guid: guid(i),
			reference: parts.length > 1 ? `${item.label} (${i + 1}/${parts.length})` : item.label,
			lead: leadIn(cards[i - 1]),
			lines,
			verseNumber: i === 0 ? verseNumber : undefined
		});
	});
	return { ...item, breaks, stale, saved: saved !== undefined && !stale, cards };
}

/** The lines of the card before, as a lead-in. Selah is not worth recalling. */
function recall(card: Card | undefined): Text | null {
	const lines = card?.lines.filter((line) => !line.selah);
	return lines?.length ? { lines, verseNumber: card!.verseNumber } : null;
}

export function planPassages(
	def: DeckDefinition,
	groups: Group<Reference>[],
	books: Record<BookId, BookText>,
	versification: Versification
): Group<Section>[] {
	const { short, link } = TRANSLATIONS[def.translation];
	const source = link ? `<a href="${link}">${short}</a>` : short;
	const done = new Set<string>();

	const planPassage = ({ label, ranges }: Reference): Section => ({
		label,
		items: ranges.flatMap((range) => {
			let previous: Card | undefined; // leads in within one range, and not across an omitted verse
			return versesIn(range, versification).map((ref): Item => {
				const verse = books[ref.book]?.chapters[ref.chapter - 1]?.find((v) => v.v === ref.verse);
				const key = verseKey(ref);
				const item = planItem(
					{
						key,
						label: verseLabel(ref),
						lines: verse?.lines ?? [],
						verseNumber: ref.verse,
						info: `${label} · ${source}`
					},
					def.breaks[key],
					(part) => `bm1:${def.id}:${def.translation}:${key}:${part}`,
					(before) =>
						verse?.title && !before
							? { lines: [{ text: verse.title, indent: 0, title: true }] }
							: recall(before ?? previous)
				);
				previous = item.cards.at(-1);
				const skipped = !verse ? 'omitted' : done.has(key) ? 'repeated' : undefined;
				done.add(key);
				return skipped ? { ...item, skipped, cards: [] } : item;
			});
		})
	});
	return groups.map(({ heading, items }) => ({ heading, items: items.map(planPassage) }));
}

export function planQuestions(
	def: DeckDefinition,
	catechism: CatechismId,
	groups: Group<number>[],
	text: CatechismText
): Group<Section>[] {
	const { short, name, credit } = CATECHISMS[catechism];

	const planQuestion = (n: number): Section => {
		const { q, a, proofs } = text.questions[n - 1];
		const label = `${short} ${n}`;
		const key = `${catechism}:${n}`;
		const info = [...(proofs.length ? [proofs.join('; ')] : []), credit ?? name].join(' · ');
		const item = planItem(
			{ key, label, lines: answerLines(a), proofs, info: escapeHtml(info) },
			def.breaks[key],
			// Part 0 has no suffix: it is the GUID of a question from before answers were split.
			(part) => `bm1:${def.id}:cat:${key}${part ? `:${part}` : ''}`,
			(before) => {
				const [first, ...rest] = before?.lines ?? [];
				const part = first ? [{ ...first, paragraph: true as const }, ...rest] : [];
				return { lines: [{ text: q, indent: 0 }, ...part] };
			}
		);
		return { label, items: [item] };
	};
	return groups.map(({ heading, items }) => ({ heading, items: items.map(planQuestion) }));
}

/** One line per paragraph of the answer. */
function answerLines(answer: string): Line[] {
	return answer
		.split('\n')
		.map((text) => text.trim())
		.filter(Boolean)
		.map((text, i): Line => ({ text, indent: 0, ...(i > 0 && { paragraph: true }) }));
}

export function makeNotes(groups: Group<Section>[]): NoteSpec[] {
	const items = groups.flatMap((g) => g.items).flatMap((section) => section.items);
	return items.flatMap(({ cards, info }) =>
		cards.map(({ guid, reference, lead, lines, verseNumber }) => ({
			guid,
			fields: {
				Reference: reference,
				Context: lead ? renderLines(lead.lines, lead.verseNumber) : '',
				Answer: renderLines(lines, verseNumber),
				Hint: renderLines(hintLines(lines)),
				Info: info
			}
		}))
	);
}
