/**
 * Creating, cleaning, validating and sharing deck definitions.
 *
 * A definition arrives from untrusted places (a file or a link), so `parseDeckDefinition` checks
 * every field. A share link is the definition as JSON, deflated, as unpadded base64url.
 */

import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { isCatechismId, retiredCatechism, withArticle, type CatechismId } from './catechisms.ts';
import type { Break, DeckDefinition, TranslationId } from './model.ts';
import { TRANSLATIONS } from './translations.ts';

const DEFAULT_NAME = 'manna.cards';
/** What a deck from "New deck" is called, with a number if that is taken. */
export const NEW_DECK_NAME = 'Memory verses';
/** A share link never unpacks to more than this many bytes of JSON, however small the link. */
export const MAX_SHARE_BYTES = 1_000_000;

export function newDeck(
	name: string,
	translation: TranslationId,
	catechism?: CatechismId
): DeckDefinition {
	return {
		v: 1,
		id: crypto.randomUUID().slice(0, 8),
		name,
		translation,
		...(catechism && { catechism }),
		list: '',
		breaks: {},
		revision: 0
	};
}

/** Anki reads `::` in a deck name as a subdeck separator, so it becomes a single colon. */
export function cleanDeckName(name: string): string {
	const clean = name.replace(/\s+/g, ' ').replace(/:{2,}/g, ':').trim();
	return clean || DEFAULT_NAME;
}

/**
 * `name`, or `name 2`, `name 3` and so on when a deck in `taken` has it already: Anki would put
 * the cards of both in one deck.
 */
export function freeDeckName(name: string, taken: Iterable<string>): string {
	const used = new Set(Array.from(taken, ankiNameKey));
	let free = name;
	for (let n = 2; used.has(ankiNameKey(free)); n++) free = `${name} ${n}`;
	return free;
}

/**
 * Equal for names that Anki's importer (tried with 26.9.4) takes for the same deck: it ignores case,
 * outer spaces and Unicode form, but not accents. Upper case first, so that "ß" equals "SS".
 */
function ankiNameKey(name: string): string {
	return cleanDeckName(name).normalize('NFC').toUpperCase().toLowerCase();
}

/** Thrown for a deck that is otherwise valid but asks for a catechism the app no longer offers. */
export class RetiredCatechismError extends Error {
	constructor(
		readonly deck: { id: string; name: string },
		/** The catechism's name, e.g. "Heidelberg Catechism". */
		readonly catechism: string
	) {
		super(`This deck uses ${withArticle(catechism)}, which manna.cards no longer offers.`);
		this.name = 'RetiredCatechismError';
	}
}

export function parseDeckDefinition(value: unknown): DeckDefinition {
	const o = asObject(value, 'deck');
	if (o.v !== 1) throw new Error(`Unsupported deck version: ${JSON.stringify(o.v)}`);
	if (typeof o.id !== 'string' || !/^[a-z0-9]{4,32}$/.test(o.id)) {
		throw new Error('Invalid deck id: expected 4 to 32 lower-case letters or digits');
	}
	if (typeof o.translation !== 'string' || !Object.hasOwn(TRANSLATIONS, o.translation)) {
		throw new Error(`Unknown translation: ${JSON.stringify(o.translation)}`);
	}
	const retired = retiredCatechism(o.catechism);
	if (o.catechism !== undefined && !retired && !isCatechismId(o.catechism)) {
		throw new Error(`Unknown catechism: ${JSON.stringify(o.catechism)}`);
	}
	if (typeof o.name !== 'string') throw new Error('Deck name must be text');
	if (typeof o.list !== 'string') throw new Error('Deck list must be text');
	if (!isCount(o.revision)) throw new Error('Deck revision must be a whole number, 0 or more');

	const breaks: Record<string, Break[]> = {};
	for (const [key, list] of Object.entries(asObject(o.breaks, 'breaks'))) {
		// A verse ("JHN.3.16") or a catechism question ("wsc:12").
		if (!/^(?:[A-Z0-9]{3}\.\d+\.\d+|[a-z]+:\d+)$/.test(key)) {
			throw new Error(`Invalid breaks key: "${key}"`);
		}
		if (!Array.isArray(list)) throw new Error(`Invalid breaks for ${key}: expected a list`);
		breaks[key] = list.map((item) => {
			const b = asObject(item, `break in ${key}`);
			if (!isCount(b.after)) throw new Error(`Break "after" in ${key} must be a whole number`);
			if (typeof b.word !== 'string') throw new Error(`Break "word" in ${key} must be text`);
			return { after: b.after, word: b.word };
		});
	}
	if (retired) throw new RetiredCatechismError({ id: o.id, name: cleanDeckName(o.name) }, retired);

	return {
		v: 1,
		id: o.id,
		name: cleanDeckName(o.name),
		translation: o.translation as TranslationId,
		...(o.catechism !== undefined && { catechism: o.catechism as CatechismId }),
		list: o.list,
		breaks,
		revision: o.revision
	};
}

export function encodeShare(def: DeckDefinition): string {
	const packed = deflateSync(strToU8(JSON.stringify(def)));
	return btoa(strFromU8(packed, true)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeShare(text: string): DeckDefinition {
	let bytes: Uint8Array;
	let json: unknown;
	try {
		const packed = strToU8(atob(text.trim().replace(/-/g, '+').replace(/_/g, '/')), true);
		if (!packed.length) throw new Error('empty');
		// fflate never grows a buffer it is given: it drops what does not fit, so a full one means too large.
		bytes = inflateSync(packed, { out: new Uint8Array(MAX_SHARE_BYTES + 1) });
		if (bytes.length <= MAX_SHARE_BYTES)
			json = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
	} catch {
		throw new Error('This link is damaged or incomplete, so the deck could not be read');
	}
	if (bytes.length > MAX_SHARE_BYTES)
		throw new Error('This link holds a deck that is too large to open');
	return parseDeckDefinition(json);
}

function asObject(value: unknown, what: string): Record<string, unknown> {
	if (typeof value !== 'object' || value === null || Array.isArray(value)) {
		throw new Error(`Expected ${what} to be an object`);
	}
	return value as Record<string, unknown>;
}

function isCount(value: unknown): value is number {
	return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}
