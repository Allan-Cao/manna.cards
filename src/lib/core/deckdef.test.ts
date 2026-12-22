import { describe, expect, it } from 'vitest';
import {
	cleanDeckName,
	decodeShare,
	encodeShare,
	freeDeckName,
	MAX_SHARE_BYTES,
	newDeck,
	parseDeckDefinition,
	RetiredCatechismError
} from './deckdef.ts';
import type { DeckDefinition } from './model.ts';

const valid: DeckDefinition = {
	v: 1,
	id: 'k3x9abcd',
	name: 'Gospel verses',
	translation: 'bsb',
	list: '# Gospel\nJohn 3:16\nPsalm 23',
	breaks: { 'JHN.3.16': [{ after: 7, word: 'Son,' }], '1JN.4.8': [] },
	revision: 3
};

describe('newDeck', () => {
	it('starts empty with a random 8-character id', () => {
		const deck = newDeck('My deck', 'kjv');
		expect(deck).toMatchObject({
			v: 1,
			name: 'My deck',
			translation: 'kjv',
			list: '',
			breaks: {},
			revision: 0
		});
		expect(deck.id).toMatch(/^[a-z0-9]{8}$/);
		expect(newDeck('x', 'bsb').id).not.toBe(deck.id);
		expect(deck).not.toHaveProperty('catechism');
	});

	it('makes a catechism deck when given one', () => {
		const deck = newDeck('Shorter', 'bsb', 'wsc');
		expect(deck).toMatchObject({ v: 1, catechism: 'wsc', translation: 'bsb', breaks: {} });
	});
});

describe('cleanDeckName', () => {
	it('trims and collapses whitespace', () => {
		expect(cleanDeckName('  My \t deck\n name ')).toBe('My deck name');
	});

	it('never leaves a subdeck separator', () => {
		for (const name of ['A::B', 'A:::B', ':: A ::', 'A :: B']) {
			expect(cleanDeckName(name)).not.toContain('::');
		}
		expect(cleanDeckName('A::B')).toBe('A:B');
	});

	it('falls back when empty', () => {
		expect(cleanDeckName('   ')).toBe('manna.cards');
		expect(cleanDeckName('')).toBe('manna.cards');
	});
});

describe('freeDeckName', () => {
	it('keeps a name no deck has', () => {
		expect(freeDeckName('Memory verses', [])).toBe('Memory verses');
		expect(freeDeckName('Memory verses', ['Memory verses 2', 'Romans Road'])).toBe('Memory verses');
	});

	it('adds the first free number, from 2', () => {
		expect(freeDeckName('Memory verses', ['Memory verses'])).toBe('Memory verses 2');
		expect(freeDeckName('Memory verses', ['Memory verses 2', 'Memory verses'])).toBe(
			'Memory verses 3'
		);
		expect(freeDeckName('Memory verses', ['Memory verses', 'Memory verses 3'])).toBe(
			'Memory verses 2'
		);
	});

	it('compares names as Anki does: by letters, not case, outer spaces or Unicode form', () => {
		expect(freeDeckName('Memory verses', [' memory VERSES ', 'MEMORY VERSES 2'])).toBe(
			'Memory verses 3'
		);
		expect(freeDeckName('Caf\u00e9', ['CAFE\u0301'])).toBe('Caf\u00e9 2');
		expect(freeDeckName('Stra\u00dfe', ['STRASSE'])).toBe('Stra\u00dfe 2');
		expect(freeDeckName('Caf\u00e9', ['Cafe'])).toBe('Caf\u00e9');
	});
});

describe('parseDeckDefinition', () => {
	it('accepts a valid definition and drops unknown properties', () => {
		expect(parseDeckDefinition({ ...valid, extra: 1 })).toEqual(valid);
	});

	it('keeps a catechism and leaves it out of a scripture deck', () => {
		expect(parseDeckDefinition({ ...valid, catechism: 'bcc' })).toEqual({
			...valid,
			catechism: 'bcc'
		});
		expect(parseDeckDefinition(valid)).not.toHaveProperty('catechism');
		expect(parseDeckDefinition({ ...valid, catechism: undefined })).not.toHaveProperty('catechism');
	});

	it('keeps breaks saved for catechism questions, keyed like "wsc:12"', () => {
		const breaks = { 'wsc:12': [{ after: 9, word: 'Spirit,' }], 'bcc:1': [] };
		expect(parseDeckDefinition({ ...valid, catechism: 'wsc', breaks }).breaks).toEqual(breaks);
	});

	it('cleans the name', () => {
		expect(parseDeckDefinition({ ...valid, name: ' A::B ' }).name).toBe('A:B');
	});

	it.each([
		['not an object', null, /object/],
		['an array', [], /object/],
		['wrong version', { ...valid, v: 2 }, /version/],
		['short id', { ...valid, id: 'abc' }, /id/],
		['upper-case id', { ...valid, id: 'ABCDEFGH' }, /id/],
		['long id', { ...valid, id: 'a'.repeat(33) }, /id/],
		['unknown translation', { ...valid, translation: 'niv' }, /translation/],
		['non-string name', { ...valid, name: 5 }, /name/],
		['non-string list', { ...valid, list: ['John 3:16'] }, /list/],
		['breaks not an object', { ...valid, breaks: [] }, /breaks/],
		['bad break key', { ...valid, breaks: { 'john 3:16': [] } }, /breaks.*john 3:16/],
		['bad question key', { ...valid, breaks: { 'WSC:12': [] } }, /breaks.*WSC:12/],
		['question key without a number', { ...valid, breaks: { 'wsc:': [] } }, /breaks/],
		['break value not an array', { ...valid, breaks: { 'JHN.3.16': {} } }, /breaks/],
		['negative after', { ...valid, breaks: { 'JHN.3.16': [{ after: -1, word: 'a' }] } }, /after/],
		[
			'fractional after',
			{ ...valid, breaks: { 'JHN.3.16': [{ after: 1.5, word: 'a' }] } },
			/after/
		],
		['non-string word', { ...valid, breaks: { 'JHN.3.16': [{ after: 1, word: 2 }] } }, /word/],
		['negative revision', { ...valid, revision: -1 }, /revision/],
		['fractional revision', { ...valid, revision: 1.5 }, /revision/],
		['missing revision', { ...valid, revision: undefined }, /revision/],
		['unknown catechism', { ...valid, catechism: 'abc' }, /catechism/],
		['inherited catechism name', { ...valid, catechism: 'toString' }, /catechism/],
		['null catechism', { ...valid, catechism: null }, /catechism/]
	])('rejects %s', (_, value, message) => {
		expect(() => parseDeckDefinition(value)).toThrow(message);
	});

	it.each([
		['bc', 'The Baptist Catechism'],
		['hc', 'Heidelberg Catechism'],
		['wlc', 'Westminster Larger Catechism']
	])('names the retired catechism %s and keeps the deck id and name', (id, catechism) => {
		let error: unknown;
		try {
			parseDeckDefinition({ ...valid, name: ' A::B ', catechism: id, breaks: {} });
		} catch (e) {
			error = e;
		}
		expect(error).toBeInstanceOf(RetiredCatechismError);
		const retired = error as RetiredCatechismError;
		expect(retired.catechism).toBe(catechism);
		expect(retired.deck).toEqual({ id: valid.id, name: 'A:B' });
		expect(retired.message).toContain(catechism);
		expect(retired.message).toMatch(/no longer/);
	});

	it('reports other mistakes before a retired catechism', () => {
		expect(() => parseDeckDefinition({ ...valid, catechism: 'hc', revision: -1 })).toThrow(
			/revision/
		);
	});

	it('drops unknown properties inside breaks', () => {
		const parsed = parseDeckDefinition({
			...valid,
			breaks: { 'JHN.3.16': [{ after: 7, word: 'Son,', junk: true }] }
		});
		expect(parsed.breaks['JHN.3.16']).toEqual([{ after: 7, word: 'Son,' }]);
	});
});

describe('share links', () => {
	it('round-trips, including non-ASCII text and the revision', async () => {
		const def = { ...valid, name: 'Ψαλμοί – 詩篇 ✝', list: '# Café\nJohn 3:16\n', revision: 12 };
		const text = await encodeShare(def);
		expect(text).toMatch(/^[A-Za-z0-9_-]+$/);
		expect(await decodeShare(text)).toEqual(def);
	});

	it('rejects a link to a retired catechism by name', async () => {
		const text = await encodeShare({ ...valid, catechism: 'wlc' } as unknown as DeckDefinition);
		await expect(decodeShare(text)).rejects.toThrow(/Westminster Larger Catechism.*no longer/);
	});

	it('rejects a link to The Baptist Catechism, with one article', async () => {
		const text = await encodeShare({ ...valid, catechism: 'bc' } as unknown as DeckDefinition);
		await expect(decodeShare(text)).rejects.toThrow(
			'This deck uses The Baptist Catechism, which manna.cards no longer offers.'
		);
	});

	it('round-trips a catechism deck', async () => {
		const def: DeckDefinition = {
			...valid,
			catechism: 'wsc',
			list: '# God\n1-3\nQ5',
			breaks: { 'wsc:5': [{ after: 9, word: 'Spirit,' }], 'wsc:2': [] }
		};
		expect(await decodeShare(await encodeShare(def))).toEqual(def);
	});

	it('keeps a typical 30-line list well under 2,000 characters', async () => {
		const list = Array.from({ length: 30 }, (_, i) => `Romans ${i + 1}:${i + 1}-${i + 3}`).join(
			'\n'
		);
		const text = await encodeShare({ ...valid, list });
		expect(text.length).toBeLessThan(1000);
	});

	it('throws a clear error on corrupt input', async () => {
		await expect(decodeShare('!!!not base64!!!')).rejects.toThrow(/link/);
		await expect(decodeShare('AAAA')).rejects.toThrow(/link/);
		await expect(decodeShare('')).rejects.toThrow(/link/);
	});

	it('opens a large deck under the size limit', async () => {
		const list = 'John 3:16\n'.repeat(90_000); // about 900 KB of JSON
		expect(await decodeShare(await encodeShare({ ...valid, list }))).toMatchObject({ list });
	});

	it('refuses a link that would unpack to more than the size limit', async () => {
		const text = await encodeShare({ ...valid, list: 'a'.repeat(MAX_SHARE_BYTES + 1) });
		expect(text.length).toBeLessThan(5000); // tiny link, huge content
		await expect(decodeShare(text)).rejects.toThrow(/too large/);
	});

	it('rejects a link whose content is not a deck', async () => {
		const text = await encodeShare({ ...valid, v: 2 } as unknown as DeckDefinition);
		await expect(decodeShare(text)).rejects.toThrow(/version/);
	});
});
