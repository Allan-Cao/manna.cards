/**
 * Converts eBible.org USFM into the committed Bible text: static/text/{translation}/{BOOK}.json,
 * and src/lib/core/versification.json (highest verse number of each chapter).
 *
 * Run `npm run build:text`, then review `git diff`. Delete .cache/usfm/ to download again.
 *
 * Only a small subset of USFM is understood. Anything else fails with the book, chapter and
 * verse, so nothing leaks into the text silently.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import * as prettier from 'prettier';
import { BOOKS } from '../src/lib/core/books.ts';
import type {
	BookText,
	Line,
	StoredVerse,
	TranslationId,
	Versification
} from '../src/lib/core/model.ts';

/**
 * Unpinned "latest" packages, last downloaded 2026-11-26. All public domain except the LSV
 * (Covenant Press, CC BY-SA 4.0).
 */
const SOURCES = {
	bsb: 'https://eBible.org/Scriptures/engbsb_usfm.zip',
	// The Protestant edition, which renders the divine name "LORD" (eng-web says "Yahweh").
	web: 'https://eBible.org/Scriptures/engwebp_usfm.zip',
	kjv: 'https://eBible.org/Scriptures/eng-kjv2006_usfm.zip',
	lsv: 'https://eBible.org/Scriptures/englsv_usfm.zip'
} satisfies Partial<Record<TranslationId, string>>;

interface Style {
	indent: Line['indent'];
	paragraph?: boolean;
	/** \nb: the chapter continues the previous chapter's paragraph. */
	noBreak?: boolean;
}

/** Markers that start a new line of text. */
const STYLES: Record<string, Style> = {
	p: { indent: 0, paragraph: true },
	pmo: { indent: 0, paragraph: true },
	pc: { indent: 0, paragraph: true },
	pi: { indent: 1, paragraph: true },
	pi1: { indent: 1, paragraph: true },
	m: { indent: 0 },
	mi: { indent: 1 },
	nb: { indent: 0, noBreak: true },
	li: { indent: 0 },
	li1: { indent: 0 },
	li2: { indent: 1 },
	q: { indent: 0 },
	q1: { indent: 0 },
	q2: { indent: 1 },
	q3: { indent: 2 },
	q4: { indent: 3 },
	qr: { indent: 1 },
	qs: { indent: 1 }
};

/** Whole source lines that are not verse text: identification, titles, headings, references. */
const DROPPED_LINES = /^\\(?:ide?|h|toc[123]|mt[123]?|ms1?|mr|s[123]?|r|sp|cl|qa)(?=\s|$).*$/gm;

/** Stands for a removed note: it marks an omitted verse and a space to close up. */
const NOTE = '\uE000';

/** Removes notes, dropped lines and Strong's numbers, and unwraps character markers. */
function stripMarkup(source: string): string {
	return (
		source
			.replace(/\\([fx]) .*?\\\1\*/gs, NOTE)
			.replace(DROPPED_LINES, '')
			.replace(/\|[^\\|]*(?=\\\+?w\*)/g, '')
			.replace(/\\\+?(?:w|wj|add|bk|it|tl|qt|bd|sc)\b[* ]?/g, '')
			// Printed in capitals ("LORD"), but a possessive stays lowercase ("LORD’s").
			.replace(/\\(\+?)nd (.*?)\\\1nd\*/gs, (_, _plus, name: string) =>
				name.toUpperCase().replace(/’S\b/g, '’s')
			)
	);
}

function clean(text: string): string {
	return (
		text
			// No space before the punctuation that follows a removed note.
			.replace(/[\s\uE000]*\uE000[\s\uE000]*(?=[,.;:!?)\]’”—–])/g, '')
			.replaceAll(NOTE, '')
			.replace(/[ \t\r\n]+/g, ' ')
			// WEB: ‘walk.’ ” would leave a quote mark as a word of its own.
			.replace(/([‘’“”])\u00a0(?=[‘’“”])/g, '$1')
			.replace(/\[\[ /g, '[[')
			.trim()
	);
}

/** Runs from an opening \f or \x to a verse or chapter marker, so the note was never closed. */
const UNCLOSED_NOTE = /\\([fx]) (?:(?!\\\1\*).)*?\\[cv]\s/s;

/**
 * A Selah: always when it ends the line, and inside it only when punctuated ("Selah.",
 * "Selah:"), so the place name ("took Selah by war") stays.
 */
const SELAH = /(?<=^|\s)(Selah)(?:[.:—]?$|[.:](?=\s))/;

/** Parses one USFM book. Throws on anything it cannot represent faithfully. */
export function parseUsfm(source: string, translation: TranslationId): BookText {
	const book = /\\id (\w+)/.exec(source)?.[1] ?? '?';
	const chapters: StoredVerse[][] = [];
	let verse: StoredVerse | undefined;
	let title: string | undefined;
	/** Style of a paragraph marker, applied to the next line that receives text. */
	let pending: Style | undefined;
	let lastIndent: Style['indent'] = 0;
	let newParagraph = false;
	let chapterStart = false;
	let omitted = false;

	function fail(message: string): never {
		const at = `${book} ${chapters.length}${verse ? `:${verse.v}` : ''}`;
		throw new Error(`${translation} ${at}: ${message}`);
	}

	function addText(raw: string): void {
		if (raw.includes(NOTE)) omitted = true;
		let text = clean(raw);
		if (text.startsWith('¶')) {
			newParagraph = true;
			text = text.slice(1).trim();
		}
		if (!text) return;
		if (!verse) fail(`text outside any verse: "${text}"`);
		if (/[¶|]/.test(text.replaceAll('||', ''))) fail(`unexpected character in "${text}"`);
		if (text === '-') {
			omitted = true; // how the LSV marks a verse it leaves out
			return;
		}
		const style: Style = pending ?? { indent: lastIndent };
		const paragraph = style.paragraph || newParagraph || (chapterStart && !style.noBreak);
		pending = undefined;
		newParagraph = chapterStart = false;

		// LSV: "||" separates poetry lines. Psalm 119 verses open with "[ALEPH]", and "[ALEPH-BET]"
		// labels an acrostic, sometimes after the psalm's title.
		const parts = text
			.replace(/^\[[A-Z]{2,}\]\s*|\[ALEPH-BET\]\s*/g, '')
			.split('||')
			.flatMap((line) => line.trim().split(SELAH))
			.map((part) => part.trim())
			.filter(Boolean);
		parts.forEach((part, i) => {
			const selah = part === 'Selah';
			verse!.lines.push({
				text: part,
				indent: selah ? 0 : style.indent,
				...(paragraph && i === 0 && { paragraph: true }),
				...(selah && { selah: true })
			});
		});
		if (parts.some((part) => part !== 'Selah')) lastIndent = style.indent;
	}

	/** A verse left without text must be one the translation omits: it has a note or a "-". */
	function endVerse(): void {
		if (title !== undefined) fail('psalm title with no verse after it');
		if (verse?.lines.length === 0) {
			if (!omitted) fail('verse has no text');
			chapters.at(-1)!.pop();
		}
		verse = undefined;
		omitted = false;
	}

	const unclosed = UNCLOSED_NOTE.exec(source);
	if (unclosed) throw new Error(`${translation} ${book}: unclosed note "${unclosed[0]}"`);

	const [before, ...tokens] = stripMarkup(source.replace(/^\uFEFF/, '')).split('\\');
	addText(before);
	for (const token of tokens) {
		const [, marker, text] = /^(\+?[a-z]+\d*\*?)(.*)$/s.exec(token) ?? fail(`stray \\${token}`);
		if (marker === 'c') {
			endVerse();
			if (Number(text) !== chapters.length + 1) fail(`chapter "${text.trim()}" out of sequence`);
			chapters.push([]);
			pending = undefined;
			lastIndent = 0;
			newParagraph = false;
			chapterStart = true;
		} else if (marker === 'v') {
			const verseTitle = title;
			title = undefined;
			endVerse();
			const [, number, rest] = /^\s*(\S*)(.*)$/s.exec(text)!;
			if (!/^\d+$/.test(number)) fail(`verse bridge or invalid verse number "${number}"`);
			const verses = chapters.at(-1) ?? fail(`verse ${number} before any chapter`);
			const v = Number(number);
			if (v <= (verses.at(-1)?.v ?? 0)) fail(`verse ${v} out of order`);
			verse = { v, ...(verseTitle && { title: verseTitle }), lines: [] };
			verses.push(verse);
			addText(rest);
		} else if (marker === 'd') {
			const heading = clean(text);
			// Empty in BSB Zechariah 12; an acrostic letter ("ALEPH") in WEB Psalm 119.
			if (/^[A-Z ]*$/.test(heading)) continue;
			if (verse) fail(`title after verse 1: "${heading}"`);
			title = heading;
		} else if (marker === 'b') {
			newParagraph = true;
			addText(text);
		} else if (marker === 'qs*') {
			addText(text);
		} else {
			const style = STYLES[marker] ?? fail(`unknown USFM marker \\${marker}`);
			pending = { ...style, paragraph: style.paragraph || pending?.paragraph };
			addText(text);
		}
	}
	endVerse();
	if (!chapters.length) fail('no chapters');
	return { book, translation, chapters };
}

export function versificationOf(books: BookText[]): Versification {
	return Object.fromEntries(books.map((b) => [b.book, b.chapters.map((c) => c.at(-1)?.v ?? 0)]));
}

async function main(): Promise<void> {
	const root = path.resolve(import.meta.dirname, '..');
	const cache = path.join(root, '.cache/usfm');
	mkdirSync(cache, { recursive: true });

	const versification: Partial<Record<TranslationId, Versification>> = {};

	for (const [translation, url] of Object.entries(SOURCES) as [TranslationId, string][]) {
		const zip = path.join(cache, path.basename(url));
		if (!existsSync(zip)) {
			const res = await fetch(url);
			if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
			writeFileSync(zip, new Uint8Array(await res.arrayBuffer()));
		}
		const entries = Object.entries(unzipSync(readFileSync(zip)));
		const books = BOOKS.map(({ id }) => {
			const entry = entries.find(([name]) => new RegExp(`^\\d+-${id}.*\\.usfm$`).test(name));
			if (!entry) throw new Error(`${translation}: missing book ${id}`);
			const book = parseUsfm(strFromU8(entry[1]), translation);
			if (book.book !== id) throw new Error(`${entry[0]}: \\id says ${book.book}`);
			return book;
		});

		const out = path.join(root, 'static/text', translation);
		rmSync(out, { recursive: true, force: true });
		mkdirSync(out, { recursive: true });
		for (const book of books) {
			writeFileSync(path.join(out, `${book.book}.json`), JSON.stringify(book) + '\n');
		}
		versification[translation] = versificationOf(books);
		console.log(`${translation}: wrote ${books.length} books`);
	}

	const versificationFile = path.join(root, 'src/lib/core/versification.json');
	const options = await prettier.resolveConfig(versificationFile);
	const json = await prettier.format(JSON.stringify(versification), {
		...options,
		filepath: versificationFile
	});
	writeFileSync(versificationFile, json);
}

if (import.meta.main) await main();
