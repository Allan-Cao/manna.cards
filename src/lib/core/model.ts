/**
 * Shared types for the core.
 *
 * The pipeline: list text -> Groups (list.ts) -> Sections of Items and Cards (cards.ts) -> NoteSpecs -> .apkg
 */

import type { FIELD_NAMES } from './anki/notetype.ts';
import type { CatechismId } from './catechisms.ts';

export type TranslationId = 'bsb' | 'web' | 'kjv' | 'lsv' | 'esv';

/** USFM book code, e.g. 'GEN', 'PSA', 'JHN', '1JN'. */
export type BookId = string;

export interface VerseRef {
	book: BookId;
	chapter: number;
	verse: number;
}

/** Inclusive range within one book. A single verse has start equal to end. */
export interface RefRange {
	start: VerseRef;
	end: VerseRef;
}

/** One entry of a deck's list, e.g. "John 14:1-3, 6". */
export interface Reference {
	/** Normalized: full book name, e.g. "Psalm 23". */
	label: string;
	ranges: RefRange[];
}

/**
 * Verse counts for one translation: book -> number of verses in each chapter.
 * Index 0 is chapter 1, so the array length is the chapter count.
 */
export type Versification = Record<BookId, number[]>;

export interface ListError {
	/** 1-based line number in the list text. */
	line: number;
	input: string;
	message: string;
}

/** What stands under one `#` heading of the list. `heading` is null before the first heading. */
export interface Group<T> {
	heading: string | null;
	items: T[];
}

/** One printed line of a verse or answer. Prose has a single line with indent 0. */
export interface Line {
	text: string;
	/** Poetry indent level. 0 for prose and for first-level poetry lines. */
	indent: 0 | 1 | 2 | 3;
	/** Set when this line starts a new paragraph or stanza. */
	paragraph?: true;
	/** Set when the line is a liturgical marker such as "Selah". */
	selah?: true;
	/** Set on a psalm title shown as a lead-in. */
	title?: true;
}

/** Bible text for one book as stored in static/text/{translation}/{BOOK}.json. */
export interface BookText {
	book: BookId;
	translation: TranslationId;
	/** chapters[0] is chapter 1. Omitted verses are simply absent. */
	chapters: StoredVerse[][];
}

export interface StoredVerse {
	v: number;
	lines: Line[];
	/** Psalm superscription, on the first verse of the psalm. */
	title?: string;
}

/**
 * A manual break inside a verse or catechism answer. Words are counted across the whole verse,
 * splitting on whitespace, starting at 0. The break sits after word `after`.
 * `word` is that word, kept so a break can be detected as stale if the text changes.
 */
export interface Break {
	after: number;
	word: string;
}

/** The source of truth for a deck. Everything else is derived from it. */
export interface DeckDefinition {
	v: 1;
	/** Random, assigned at creation, never changes. Namespaces note GUIDs and tags. */
	id: string;
	name: string;
	translation: TranslationId;
	/**
	 * Set for a catechism deck, whose list holds question numbers (`5`, `1-10`) instead of
	 * references. Absent for a scripture deck. The translation is kept but unused.
	 */
	catechism?: CatechismId;
	/** One reference per line, `#` lines are headings. */
	list: string;
	/**
	 * Key is "BOOK.chapter.verse", e.g. "JHN.3.16", or in a catechism deck "catechism:question",
	 * e.g. "wsc:12", for its answer. Missing key: automatic. Empty array: never split.
	 */
	breaks: Record<string, Break[]>;
	/** Incremented on every export. */
	revision: number;
}

export interface NoteSpec {
	/** Anki's identity for the note. Never derived from text, or a correction would lose progress. */
	guid: string;
	/** Field HTML. */
	fields: Record<(typeof FIELD_NAMES)[number], string>;
}

export interface DeckBuild {
	deckName: string;
	/** New cards are introduced in this order. */
	notes: NoteSpec[];
	/** Put on every note. */
	tag: string;
	/** Unix time in seconds. Used as every note's modification time. */
	exportedAt: number;
	/** Deck description (HTML), shown on the deck's overview screen. */
	description?: string;
}
