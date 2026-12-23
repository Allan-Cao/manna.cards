/**
 * The whole path from a deck definition to the notes of one export. The caller supplies the text
 * loaders, writes the package (anki/apkg.ts) and bumps `def.revision`.
 */

import { makeNotes, planPassages, planQuestions, type Section } from './cards.ts';
import { CATECHISMS, type CatechismId, type CatechismText } from './catechisms.ts';
import { cleanDeckName } from './deckdef.ts';
import { revisionTag } from './diff.ts';
import { parseList, parseQuestionList } from './list.ts';
import type {
	BookId,
	BookText,
	DeckBuild,
	DeckDefinition,
	Group,
	ListError,
	Reference,
	TranslationId
} from './model.ts';
import { escapeHtml } from './render.ts';
import { checkEsvLimits, esvVersesNeeded } from './sources/esv.ts';
import { TRANSLATIONS } from './translations.ts';
import { versificationFor } from './versification.ts';

export interface Loaders {
	/** Bundled text is loaded by whole book; the ESV by verse, so it may hold only those of `refs`. */
	books: (
		translation: TranslationId,
		bookIds: BookId[],
		refs: Reference[]
	) => Promise<Record<BookId, BookText>>;
	catechism: (id: CatechismId) => Promise<CatechismText>;
}

export interface BuildResult {
	build: DeckBuild;
	/** Every passage or question of the list with its cards, by heading. */
	groups: Group<Section>[];
	/** Invalid list lines. The valid lines are still built. */
	errors: ListError[];
	/** Crossway's ESV limits, when the deck passes them. Then no text is loaded and nothing is built. */
	limitErrors: string[];
}

export async function buildDeck(
	def: DeckDefinition,
	load: Loaders,
	exportedAt: number
): Promise<BuildResult> {
	let groups: Group<Section>[] = [];
	let errors: ListError[];
	let limitErrors: string[] = [];
	let description: string | undefined;

	if (def.catechism) {
		const { count, credit } = CATECHISMS[def.catechism];
		const list = parseQuestionList(def.list, count);
		errors = list.errors;
		description = credit && escapeHtml(credit);
		if (list.groups.length) {
			groups = planQuestions(def, def.catechism, list.groups, await load.catechism(def.catechism));
		}
	} else {
		const { copyright, link } = TRANSLATIONS[def.translation];
		const versification = versificationFor(def.translation);
		const list = parseList(def.list, versification);
		errors = list.errors;
		description = copyright && `${copyright}<br><a href="${link}">${link}</a>`;
		const refs = list.groups.flatMap((g) => g.items);
		if (def.translation === 'esv') {
			limitErrors = checkEsvLimits(esvVersesNeeded(refs, versification), versification);
		}
		if (!limitErrors.length) {
			const bookIds = [...new Set(refs.map((ref) => ref.ranges[0].start.book))];
			const books = await load.books(def.translation, bookIds, refs);
			groups = planPassages(def, list.groups, books, versification);
		}
	}
	const build: DeckBuild = {
		deckName: cleanDeckName(def.name),
		notes: makeNotes(groups),
		tag: revisionTag(def),
		exportedAt,
		description
	};
	return { build, groups, errors, limitErrors };
}
