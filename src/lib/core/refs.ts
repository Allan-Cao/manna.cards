/**
 * Strict parsing of one reference ("John 14:1-3, 6") into verse ranges plus a normalized label.
 *
 * Grammar, after the book name (spaces around `:` `-` `,` are optional, `.` may replace `:`):
 *   item = N | N-N | C:V | C:V-V | C:V-C:V
 * A bare N is a whole chapter in the first item and a verse after that, except in single-chapter
 * books (Jude 5 is verse 5; Jude 1 is the whole book). After a whole chapter it could be either,
 * so it is an error ("Psalm 23, 24").
 *
 * Label rules: full book name, `:` and `-`, items joined by ", ". A first item that covers whole
 * chapters is written as chapters ("Psalm 23", "Psalm 1-2"). Later items drop the chapter when it
 * equals the previous item's last chapter. Single-chapter books never show the chapter ("Jude 5"),
 * except a lone verse 1, which is "Jude 1:1" because "Jude 1" means the whole book.
 * Items keep the order they were typed in; one that starts right after the previous item joins it.
 */

import { BOOKS, findBook, isSingleChapter, type Book } from './books.ts';
import type { BookId, RefRange, Reference, VerseRef, Versification } from './model.ts';

/** Hyphens, dashes and the minus sign, all read as "-". */
export const DASHES = /[\u2010-\u2015\u2212]/g;

/** [C:]N or [C:]N-[C:]N, but not C-C:V. */
const ITEM = /^(?!\d+-\d+:)(?:(\d+):)?(\d+)(?:-(?:(\d+):)?(\d+))?$/;

export function parseReference(input: string, versification: Versification): Reference {
	const text = input.trim().replace(DASHES, '-').replace(/\s+/g, ' ');
	if (!text) throw new Error('Empty reference');
	// "1. John 3:16" could be John in a numbered list or 1 John.
	if (/^\d+ ?\.(?!\d)/.test(text)) {
		throw new Error('Write "1 John", or remove the list number');
	}

	// Book name: an optional leading digit, then everything up to the first other digit.
	const split = /^((?:\d\s*)?[^\d]+?)\s*(\d.*)?$/.exec(text);
	const book = split && findBook(split[1]);
	if (!split || !book) throw new Error(`Unknown book "${split ? split[1] : text}"`);
	if (split[2] === undefined)
		throw new Error(`${book.name} needs a chapter, e.g. "${book.name} 1"`);
	const counts = versification[book.id];
	if (!counts) throw new Error(`No verse data for ${book.name}`);

	const spec = split[2].replace(/(\d)\s*\.\s*(\d)/g, '$1:$2').replace(/\s*([:,-])\s*/g, '$1');

	const ranges: RefRange[] = [];
	// The chapter a bare number is a verse of. While null, a bare number is a whole chapter.
	let chapter = book.singleChapter && !/^0*1(,|$)/.test(spec) ? 1 : null;
	for (const item of spec.split(',')) {
		const m = ITEM.exec(item);
		if (!m) {
			throw new Error(`Cannot read "${text}". Write it like "John 3:16-18" or "John 14:1-3, 6"`);
		}
		const wholeChapters = m[1] === undefined && chapter === null;
		if (wholeChapters && ranges.length) {
			throw new Error(
				`Is "${item}" a chapter or a verse? Put each chapter on its own line, or write verses like 3:16`
			);
		}
		const range = toRange(m, book, counts, chapter);
		if (!wholeChapters) chapter = range.end.chapter;

		const [start, end] = [ordinal(range.start, counts), ordinal(range.end, counts)];
		const clash = ranges.find(
			(r) => ordinal(r.start, counts) <= end && start <= ordinal(r.end, counts)
		);
		if (clash) {
			const [a, b] = [clash, range].map((r) => `${book.name} ${itemLabel(r, counts)}`);
			throw new Error(`${a} and ${b} overlap; write them as one range`);
		}
		const previous = ranges.at(-1);
		if (previous && start === ordinal(previous.end, counts) + 1) previous.end = range.end;
		else ranges.push(range);
	}

	const items = ranges.map((range, i) => itemLabel(range, counts, ranges[i - 1]?.end.chapter));
	return { label: `${book.name} ${items.join(', ')}`, ranges };
}

/** The verses of one ITEM match; its bare numbers are verses of `chapter`, or chapters if null. */
function toRange(
	[item, c1, n1, c2, n2 = n1]: RegExpExecArray,
	book: Book,
	counts: number[],
	chapter: number | null
): RefRange {
	const whole = c1 === undefined && chapter === null;
	const from = Number(c1 ?? chapter ?? n1);
	const to = Number(c2 ?? (whole ? n2 : from));
	const start = { book: book.id, chapter: from, verse: whole ? 1 : Number(n1) };
	const end = { book: book.id, chapter: to, verse: whole ? counts[to - 1] : Number(n2) };
	checkVerse(start, book, counts);
	checkVerse(end, book, counts);
	if (ordinal(start, counts) > ordinal(end, counts)) {
		throw new Error(`"${item}" is a reversed range: the start must come before the end`);
	}
	return { start, end };
}

function checkVerse({ chapter, verse }: VerseRef, { name }: Book, counts: number[]): void {
	if (chapter === 0) throw new Error('Chapter 0 does not exist; chapters start at 1');
	if (chapter > counts.length) {
		const has = counts.length === 1 ? '1 chapter' : `${counts.length} chapters`;
		throw new Error(`${name} has ${has}, so chapter ${chapter} does not exist`);
	}
	if (verse === 0) throw new Error('Verse 0 does not exist; verses start at 1');
	const last = counts[chapter - 1];
	if (verse > last) {
		const where = counts.length === 1 ? name : `${name} ${chapter}`;
		throw new Error(`${where} has ${last} verses, so verse ${verse} does not exist`);
	}
}

/** Position of a verse counted from the start of the book, so adjacent chapters compare correctly. */
function ordinal({ chapter, verse }: VerseRef, counts: number[]): number {
	return counts.slice(0, chapter - 1).reduce((n, count) => n + count, verse);
}

/** One comma-separated piece of the label. `current` is the previous item's last chapter, if any. */
function itemLabel({ start, end }: RefRange, counts: number[], current?: number): string {
	if (current === undefined && start.verse === 1 && end.verse === counts[end.chapter - 1]) {
		return start.chapter === end.chapter ? `${start.chapter}` : `${start.chapter}-${end.chapter}`;
	}
	if (start.chapter !== end.chapter) {
		return `${start.chapter}:${start.verse}-${end.chapter}:${end.verse}`;
	}
	const verses = start.verse === end.verse ? `${start.verse}` : `${start.verse}-${end.verse}`;
	const bare = start.chapter === current || hidesChapter(start.book, end.verse === 1);
	return bare ? verses : `${start.chapter}:${verses}`;
}

/**
 * The single-chapter label rule, for item and verse labels alike: no chapter ("Jude 5"), except
 * for a lone verse 1, because "Jude 1" is the whole book.
 */
function hidesChapter(book: BookId, loneFirstVerse: boolean): boolean {
	return isSingleChapter(book) && !loneFirstVerse;
}

/** "JHN.3.16" */
export function verseKey(ref: VerseRef): string {
	return `${ref.book}.${ref.chapter}.${ref.verse}`;
}

const BOOK_NAMES = new Map(BOOKS.map((book) => [book.id, book.name]));

/** "John 3:16"; "Jude 5" but "Jude 1:1". */
export function verseLabel(ref: VerseRef): string {
	const name = BOOK_NAMES.get(ref.book) ?? ref.book;
	if (hidesChapter(ref.book, ref.verse === 1)) return `${name} ${ref.verse}`;
	return `${name} ${ref.chapter}:${ref.verse}`;
}

/** Every verse of the range, in order. Verses the translation omits are included. */
export function versesIn({ start, end }: RefRange, versification: Versification): VerseRef[] {
	const verses: VerseRef[] = [];
	for (let chapter = start.chapter; chapter <= end.chapter; chapter++) {
		const last = chapter === end.chapter ? end.verse : versification[start.book][chapter - 1];
		for (let verse = chapter === start.chapter ? start.verse : 1; verse <= last; verse++) {
			verses.push({ book: start.book, chapter, verse });
		}
	}
	return verses;
}
