/**
 * Builds the app's bundled catechisms:
 *   static/catechisms/{id}.json  one CatechismText per catechism, compact JSON
 * wsc comes from Creeds.json (NonlinearFruit, public domain texts), its proofs from the TCP's
 * transcription of a 1649 printing (see tcp-shorter-catechism.ts); bcc from Fairview Baptist
 * Church's web page, used by permission (see fairview-catechism.ts); hsc from the Internet Archive's
 * OCR of an 1860 public-domain printing of the Compendium (see rca-compendium.ts).
 *
 * Run:  npx tsx scripts/build-catechisms.ts            (downloads the sources into .cache/ once)
 *       npx tsx scripts/build-catechisms.ts --refresh  (downloads them again)
 *
 * Only the question, the plain answer and the proof-text list are kept. A wrong question count or
 * numbering makes the build fail. The conversion functions are pure; only `main` does I/O.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CATECHISMS } from '../src/lib/core/catechisms.ts';
import { parseReference } from '../src/lib/core/refs.ts';
import { versificationFor } from '../src/lib/core/versification.ts';
import type {
	Catechism,
	CatechismId,
	CatechismQuestion,
	CatechismText
} from '../src/lib/core/catechisms.ts';
import {
	parseFairviewHtml,
	proofLabels,
	splitProof,
	straightenQuotes
} from './fairview-catechism.ts';
import {
	COMPENDIUM_ADDED_PROOFS,
	COMPENDIUM_CITATIONS,
	COMPENDIUM_FIXES,
	addProofs,
	applyFixes,
	moveCitations,
	normaliseLines,
	parseCompendium,
	sliceCompendium,
	tidyReferences,
	type Citation,
	type Fix
} from './rca-compendium.ts';
import {
	WSC_PROOF_FIXES,
	fixNotes,
	marginLabels,
	parseShorterCatechism,
	type Fix as MarginFix
} from './tcp-shorter-catechism.ts';

/** The verse counts that every catechism's proofs are checked against. */
const KJV = versificationFor('kjv');

/** Collapses whitespace and drops any space left before punctuation ("Creation ," becomes "Creation,"). */
const collapse = (s: string) =>
	s
		.replace(/\s+/g, ' ')
		.replace(/ ([,;:.?!])/g, '$1')
		.trim();

export function cleanQuestion(text: string): string {
	return collapse(text);
}

/** Trims, collapses whitespace (see `collapse`), strips `[n]` proof markers and ends the answer with terminal punctuation. */
export function cleanAnswer(text: string): string {
	let out = collapse(text.replace(/\s*\[\d+\]/g, ''));
	if (out !== '' && !/[.!?]["'”’)]*$/.test(out)) out += '.';
	return out;
}

/** Cleans each line as `cleanAnswer` would, keeping the line breaks (one per commandment or article). */
export function cleanAnswerLines(text: string): string {
	return cleanAnswer(text.split('\n').map(collapse).filter(Boolean).join('\u0000')).replaceAll(
		'\u0000',
		'\n'
	);
}

export interface RawEntry {
	Number: number;
	Question: string;
	Answer: string;
}

export interface RawCatechism {
	Data: RawEntry[];
}

/** The questions of the Shorter Catechism that the Assembly gave no proof ("How doth God execute his decrees?"). */
export const WSC_WITHOUT_PROOFS: readonly number[] = [8];

/** Lower-case words of a question, for lining up two printings with different spelling. */
const words = (text: string) => new Set(text.toLowerCase().match(/[a-z]+/g) ?? []);

/**
 * The Shorter Catechism: question and answer text from Creeds.json, proofs from the margin of the
 * 1649 printing (see tcp-shorter-catechism.ts), corrected by `fixes`. Besides the usual checks,
 * the printing has as many questions as the text and each shares most of its words with the
 * text's (half the words of the longer), and every question has proofs except those in
 * `withoutProofs`.
 */
export function convertShorterCatechism(
	creeds: RawCatechism,
	tei: string,
	catechism: Catechism = CATECHISMS.wsc,
	withoutProofs: readonly number[] = WSC_WITHOUT_PROOFS,
	fixes: Readonly<Record<number, readonly MarginFix[]>> = WSC_PROOF_FIXES
): CatechismText {
	const { id, count } = catechism;
	const text = creeds.Data.map((e): CatechismQuestion => ({
		n: e.Number,
		q: cleanQuestion(e.Question),
		a: cleanAnswer(e.Answer),
		proofs: []
	}));
	checkQuestions(id, count, text);
	const margin = parseShorterCatechism(tei);
	if (margin.length !== text.length) {
		throw new Error(
			`${id}: ${margin.length} questions in the printing, ${text.length} in the text`
		);
	}
	const questions = text.map((question, i): CatechismQuestion => {
		const { n } = question;
		const printed = margin[i];
		const [ours, theirs] = [words(question.q), words(printed.q)];
		const shared = [...theirs].filter((w) => ours.has(w)).length;
		if (shared < Math.max(ours.size, theirs.size) / 2) {
			throw new Error(`${id}: question ${n} "${printed.q}" does not match "${question.q}"`);
		}
		const proofs: string[] = [];
		for (const note of fixNotes(n, printed.notes, fixes)) {
			for (const label of marginLabels(note, KJV)) {
				if (!proofs.includes(label)) proofs.push(label);
			}
		}
		return { ...question, proofs };
	});
	checkProofs(id, questions, withoutProofs);
	return {
		id,
		source:
			'Creeds.json (public domain); proofs from The Confession of Faith and Catechisms (London: Robert Bostock, 1649), EEBO-TCP A80320 (CC0)',
		questions
	};
}

/** Throws unless there are `count` questions numbered from 1, each with a question and an answer. */
function checkQuestions(id: CatechismId, count: number, questions: CatechismQuestion[]): void {
	if (questions.length !== count) {
		throw new Error(`${id}: expected ${count} questions, found ${questions.length}`);
	}
	questions.forEach((q, i) => {
		if (q.n !== i + 1) throw new Error(`${id}: question ${i + 1} is numbered ${q.n}`);
		if (q.q === '' || q.a === '')
			throw new Error(`${id}: question ${q.n} has an empty question or answer`);
	});
}

/**
 * Throws unless every proof label, less its part-verse letters ("5a"), reads back unchanged through
 * the app's reference parser, and every question has proofs except those in `withoutProofs`.
 */
function checkProofs(
	id: CatechismId,
	questions: CatechismQuestion[],
	withoutProofs?: readonly number[]
): void {
	for (const { n, proofs } of questions) {
		for (const label of proofs) {
			const plain = label.replace(/(\d)[a-z]+/g, '$1').replaceAll('–', '-');
			let parsed: string;
			try {
				parsed = parseReference(plain, KJV).label;
			} catch (e) {
				throw new Error(`${id}: question ${n}: ${label}: ${(e as Error).message}`, { cause: e });
			}
			if (parsed !== plain) {
				throw new Error(`${id}: question ${n}: ${label} reads back as ${parsed}`);
			}
		}
		if (!withoutProofs) continue;
		const expectNone = withoutProofs.includes(n);
		if (expectNone && proofs.length) throw new Error(`${id}: question ${n} has proofs`);
		if (!expectNone && !proofs.length) throw new Error(`${id}: question ${n} has no proof`);
	}
}

/** The questions of The Baptist Catechism for Children whose answer has no proof list ("Six."). */
export const BCC_WITHOUT_PROOFS: readonly number[] = [108];

/**
 * The Fairview page as a CatechismText. Besides the usual checks, every question has proofs
 * except those in `withoutProofs`, and the page's sections start where the registry's do.
 */
export function convertFairview(
	html: string,
	catechism: Catechism = CATECHISMS.bcc,
	withoutProofs: readonly number[] = BCC_WITHOUT_PROOFS
): CatechismText {
	const { id, credit, count, sections } = catechism;
	if (!credit) throw new Error(`${id}: the registry has no credit for this source`);
	const parsed = parseFairviewHtml(html);
	const questions = parsed.entries.map(({ n, q, body }): CatechismQuestion => {
		const { answer, proof } = splitProof(body);
		return {
			n,
			q: cleanQuestion(straightenQuotes(q)),
			a: cleanAnswer(straightenQuotes(answer)),
			proofs: proof === null ? [] : proofLabels(proof)
		};
	});
	checkQuestions(id, count, questions);
	checkProofs(id, questions, withoutProofs);
	const starts = (list: readonly { first: number }[]) => list.map((s) => s.first).join(',');
	if (sections && starts(sections) !== starts(parsed.sections)) {
		throw new Error(
			`${id}: the page's sections start at ${starts(parsed.sections)}, the registry's at ${starts(sections)}`
		);
	}
	return { id, source: credit, questions };
}

/**
 * The Compendium from the OCR text of its printing (see rca-compendium.ts), corrected by `fixes`,
 * with the Scripture citations printed in answers moved into proofs by `citations`, and the proofs
 * manna.cards adds (`added`) after them.
 * Besides the usual checks, the printed parts start where the registry's sections do; the registry
 * may add a first section for the questions before the first part.
 */
export function convertCompendium(
	djvu: string,
	catechism: Catechism = CATECHISMS.hsc,
	fixes: readonly Fix[] = COMPENDIUM_FIXES,
	citations: Readonly<Record<number, readonly Citation[]>> = COMPENDIUM_CITATIONS,
	added: Readonly<Record<number, string>> = COMPENDIUM_ADDED_PROOFS
): CatechismText {
	const { id, credit, count, sections } = catechism;
	if (!credit) throw new Error(`${id}: the registry has no credit for this source`);
	const parsed = parseCompendium(applyFixes(normaliseLines(sliceCompendium(djvu)), fixes));
	const questions = parsed.entries.map(({ n, q, a }): CatechismQuestion => {
		const moved = moveCitations(n, tidyReferences(cleanAnswerLines(a)), citations);
		const proofs: string[] = [];
		for (const label of addProofs(n, moved.refs, added).flatMap(proofLabels)) {
			if (!proofs.includes(label)) proofs.push(label);
		}
		return { n, q: cleanQuestion(tidyReferences(q)), a: moved.a, proofs };
	});
	checkQuestions(id, count, questions);
	checkProofs(id, questions);
	const printed = parsed.sections.map((s) => s.first);
	if (printed[0] !== 1) printed.unshift(1);
	const registry = (sections ?? []).map((s) => s.first);
	if (printed.join(',') !== registry.join(',')) {
		throw new Error(
			`${id}: the printed sections start at ${printed.join(',')}, the registry's at ${registry.join(',')}`
		);
	}
	return { id, source: credit, questions };
}

interface Download {
	url: string;
	/** Under .cache/. */
	cache: string;
}

interface Source {
	/** Downloaded once each and passed to `convert` in this order. */
	files: Download[];
	convert: (...bodies: string[]) => CatechismText;
}

const CREEDS_URL = 'https://raw.githubusercontent.com/NonlinearFruit/Creeds.json/master/creeds/';
const creedsFile = (file: string): Download => ({
	url: CREEDS_URL + file,
	cache: `creeds/${file}`
});
const SOURCES: Record<CatechismId, Source> = {
	wsc: {
		files: [
			creedsFile('westminster_shorter_catechism.json'),
			{
				url: 'https://raw.githubusercontent.com/textcreationpartnership/A80320/master/A80320.xml',
				cache: 'tcp/A80320.xml'
			}
		],
		convert: (json, tei) => convertShorterCatechism(JSON.parse(json) as RawCatechism, tei)
	},
	bcc: {
		files: [
			{
				url: 'https://www.fairviewbaptistchurch.ca/childrens-catechism/',
				cache: 'fairview/childrens-catechism.html'
			}
		],
		convert: (body) => convertFairview(body)
	},
	hsc: {
		files: [
			{
				url: 'https://archive.org/download/psalmshymnswit00refo/psalmshymnswit00refo_djvu.txt',
				cache: 'archive/psalmshymnswit00refo_djvu.txt'
			}
		],
		convert: (body) => convertCompendium(body)
	}
};

const root = new URL('../', import.meta.url);

async function main(): Promise<void> {
	const refresh = process.argv.includes('--refresh');
	const cacheDir = new URL('.cache/', root);
	const outDir = new URL('static/catechisms/', root);
	mkdirSync(fileURLToPath(outDir), { recursive: true });
	for (const id of Object.keys(SOURCES) as CatechismId[]) {
		const { files, convert } = SOURCES[id];
		const bodies: string[] = [];
		for (const { url, cache } of files) {
			const file = new URL(cache, cacheDir);
			if (refresh || !existsSync(file)) {
				const res = await fetch(url);
				if (!res.ok) throw new Error(`Download of ${url} failed: HTTP ${res.status}`);
				mkdirSync(fileURLToPath(new URL('./', file)), { recursive: true });
				writeFileSync(file, Buffer.from(await res.arrayBuffer()));
			}
			bodies.push(readFileSync(file, 'utf8'));
		}
		const text = convert(...bodies);
		writeFileSync(new URL(`${id}.json`, outDir), JSON.stringify(text) + '\n');
		console.log(`${id}: ${text.questions.length} questions`);
	}
}

const entry = process.argv[1] && pathToFileURL(process.argv[1]).href;
if (import.meta.url === entry) await main();
