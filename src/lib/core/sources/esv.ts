/**
 * ESV text, fetched at build time because Crossway's terms do not allow shipping it. Pure: plans
 * the queries, checks Crossway's limits and parses the responses; ui/esv.ts does the fetching.
 *
 * The parser relies on the parameters worker/esv.ts sends: verse numbers on, no references,
 * headings, footnotes or copyright, Selahs on, paragraphs indented 2 spaces, poetry lines 4
 * (continuation 8, 12, ...), "declares the LORD" 40 and psalm doxologies 30 more, no wrapping.
 */
import { BOOKS } from '../books.ts';
import type {
	BookId,
	BookText,
	Line,
	Reference,
	StoredVerse,
	Versification,
	VerseRef
} from '../model.ts';
import { versesIn } from '../refs.ts';

/** The part of the ESV API's passage/text response that is read. */
export interface EsvResponse {
	/** [startId, endId] of each passage, in the order of `passages`. */
	parsed: [number, number][];
	passages: string[];
}

/** Crossway: no more than 500 verses, and no more than half of any book. */
export const ESV_MAX_VERSES = 500;

const BOOK_NUMBER = new Map(BOOKS.map((b, i) => [b.id, i + 1]));

/** 8-digit ESV API id: book number in Protestant order, chapter, verse. JHN 3:16 -> 43003016. */
export function esvId(ref: VerseRef): number {
	return BOOK_NUMBER.get(ref.book)! * 1_000_000 + ref.chapter * 1000 + ref.verse;
}

function esvRef(id: number): VerseRef {
	const book = BOOKS[Math.floor(id / 1_000_000) - 1].id;
	return { book, chapter: Math.floor(id / 1000) % 1000, verse: id % 1000 };
}

/** The id of every verse the deck shows, each once. A lead-in never comes from outside the list. */
export function esvVersesNeeded(refs: Reference[], versification: Versification): number[] {
	const ranges = refs.flatMap((ref) => ref.ranges);
	return [...new Set(ranges.flatMap((range) => versesIn(range, versification)).map(esvId))];
}

/** Crossway's limits, as messages for the user. Empty when the deck may be built. */
export function checkEsvLimits(ids: number[], versification: Versification): string[] {
	const errors: string[] = [];
	if (ids.length > ESV_MAX_VERSES) {
		errors.push(
			`ESV decks are limited to ${ESV_MAX_VERSES} verses, and this one shows ${ids.length} (including lead-in verses).`
		);
	}
	const books = ids.map((id) => esvRef(id).book);
	for (const book of BOOKS) {
		const shown = books.filter((id) => id === book.id).length;
		const total = versification[book.id]?.reduce((a, b) => a + b, 0) ?? 0;
		const half = Math.floor(total / 2);
		if (shown > half) {
			const name = book.id === 'PSA' ? 'Psalms' : book.name;
			errors.push(
				`ESV decks may include at most half of a book: ${name} has ${total} verses, so at most ${half}; this deck shows ${shown}.`
			);
		}
	}
	return errors;
}

/** Longest `q` esvQuery writes, under the proxy's 2000-character limit (worker/esv.ts). */
export const ESV_MAX_QUERY_LENGTH = 1900;

/**
 * The `q` values that fetch these verses: runs within a chapter as "start-end", a single verse as
 * its id, comma-separated (the API does not parse ids joined by ";").
 */
export function esvQuery(ids: number[]): string[] {
	const runs: [number, number][] = [];
	for (const id of ids.toSorted((a, b) => a - b)) {
		const last = runs.at(-1);
		if (last && id === last[1] + 1) last[1] = id;
		else runs.push([id, id]);
	}
	const queries: string[] = [];
	for (const [start, end] of runs) {
		const part = start === end ? `${start}` : `${start}-${end}`;
		const query = queries.at(-1);
		if (query && query.length + part.length < ESV_MAX_QUERY_LENGTH) {
			queries[queries.length - 1] = `${query},${part}`;
		} else queries.push(part);
	}
	return queries;
}

interface RawLine {
	/** Leading spaces. */
	lead: number;
	text: string;
	/** A blank line (empty or spaces only) comes before it. */
	afterBlank: boolean;
	/** The very next line is empty (""), which in this output follows a heading or a prose paragraph. */
	beforeEmpty: boolean;
}

/** `[[` opens a passage the ESV brackets as not in the earliest manuscripts (Mark 16:9-20). */
const MARKER = /(\[\[)?\[(\d+)\]/g;

/** Poetry indent from leading spaces: 4 -> 0, 8 -> 1, 12 -> 2, 16 -> 3; "declares" and doxology lines -> 2. */
function indentOf(lead: number): Line['indent'] {
	if (lead >= 20) return 2;
	return Math.max(0, Math.min(3, Math.floor(lead / 4) - 1)) as Line['indent'];
}

function rawLines(passage: string): RawLine[] {
	const split = passage.split('\n');
	const out: RawLine[] = [];
	let blank = false;
	split.forEach((line, i) => {
		const text = line.trim();
		if (!text) {
			blank = true;
			return;
		}
		const lead = line.length - line.trimStart().length;
		out.push({ lead, text, afterBlank: blank, beforeEmpty: split[i + 1] === '' });
		blank = false;
	});
	return out;
}

/** Prose is indented 2, or 6 where it resumes inside a verse after a quoted poem (Hebrews 1:5). */
function isProse(line: RawLine): boolean {
	return line.lead % 4 === 2;
}

/**
 * A heading line: indented 0 or 4, no verse marker, followed directly by an empty line (poetry
 * stanzas end with a line of spaces instead) and then by a line starting with a verse marker.
 * Superscriptions, acrostic letters ("Aleph") and the textual notes before disputed passages look
 * like this. Anything else is kept as text: dropping a heading by mistake is better than a verse.
 */
function isHeading(line: RawLine, next: RawLine | undefined): boolean {
	return (
		(line.lead === 0 || line.lead === 4) &&
		line.beforeEmpty &&
		!/\[\d+\]/.test(line.text) &&
		!!next &&
		/^(\[\[)?\[\d+\]/.test(next.text)
	);
}

function startsWithVerseOne(line: RawLine | undefined): boolean {
	return !!line && /^(\[\[)?\[1\]/.test(line.text);
}

/** Splits a final "Selah" off as its own line, as the bundled text has it. */
function withSelah(text: string, indent: Line['indent']): Line[] {
	if (text === 'Selah') return [{ text, indent: 0, selah: true }];
	if (text.endsWith(' Selah')) {
		return [
			{ text: text.slice(0, -' Selah'.length).trimEnd(), indent },
			{ text: 'Selah', indent: 0, selah: true }
		];
	}
	return [{ text, indent }];
}

function parsePassage(passage: string, startId: number, out: Map<number, StoredVerse>): void {
	const start = esvRef(startId);
	const bookNumber = Math.floor(startId / 1_000_000);
	let chapter = start.chapter;
	let current: StoredVerse | null = null;
	let currentId = 0;
	let title: string | undefined;
	/** The double bracket opening a disputed passage, waiting for the verse text it belongs to. */
	let prefix = '';
	let first = true;

	/** Adds text to the open verse. False when there was nothing to add. */
	const add = (text: string, indent: Line['indent'], paragraph: boolean): boolean => {
		if (!current || !text) return false;
		withSelah(prefix + text, indent).forEach((line, i) => {
			if (paragraph && i === 0) line.paragraph = true;
			current!.lines.push(line);
		});
		prefix = '';
		return true;
	};
	const close = () => {
		if (current?.lines.length) out.set(currentId, current);
		current = null;
	};

	const lines = rawLines(passage);
	lines.forEach((line, i) => {
		if (isHeading(line, lines[i + 1])) {
			// A superscription stands before verse 1 of a psalm. Psalm 119's acrostic letters do too,
			// but they are headings, not part of the text.
			const target = current ? chapter + 1 : chapter;
			if (start.book === 'PSA' && target !== 119 && startsWithVerseOne(lines[i + 1])) {
				title = line.text;
			}
			return;
		}
		const indent = isProse(line) ? 0 : indentOf(line.lead);
		// The start of the response says nothing about paragraphs unless it starts a chapter.
		let paragraph = first ? start.verse === 1 : line.afterBlank;
		first = false;
		let at = 0;
		for (const m of line.text.matchAll(MARKER)) {
			if (add(line.text.slice(at, m.index).trim(), indent, paragraph)) paragraph = false;
			const verse = Number(m[2]);
			if (current && verse <= currentId % 1000) chapter++;
			close();
			currentId = bookNumber * 1_000_000 + chapter * 1000 + verse;
			current = { v: verse, lines: [] };
			if (verse === 1 && title !== undefined) current.title = title;
			title = undefined;
			prefix = m[1] ?? '';
			at = m.index + m[0].length;
		}
		add(line.text.slice(at).trim(), indent, paragraph);
	});
	close();
}

/**
 * The verses of one response, by id. A verse the ESV leaves out is absent, and asking for one alone
 * (Matthew 17:21) returns a neighbour instead: keep only what was asked for.
 */
export function parseEsvResponse({ parsed, passages }: EsvResponse): Map<number, StoredVerse> {
	const verses = new Map<number, StoredVerse>();
	passages.forEach((passage, i) => {
		if (parsed[i]) parsePassage(passage, parsed[i][0], verses);
	});
	return verses;
}

/** The verses in the shape of the bundled text. Chapters hold only these, in any order. */
export function esvBooks(verses: Iterable<[number, StoredVerse | null]>): Record<BookId, BookText> {
	const books: Record<BookId, BookText> = {};
	for (const [id, verse] of verses) {
		if (!verse) continue;
		const { book, chapter } = esvRef(id);
		books[book] ??= { book, translation: 'esv', chapters: [] };
		(books[book].chapters[chapter - 1] ??= []).push(verse);
	}
	return books;
}
