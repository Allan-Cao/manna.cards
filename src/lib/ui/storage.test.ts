import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { DeckDefinition } from '#lib/core/model.ts';

type Storage = typeof import('./storage.ts');
let storage: Storage;
let store: Record<string, string>;
/** Methods are not enumerable, as in a real Storage, whose own keys are the stored ones. */
function stubStorage(overrides: Partial<globalThis.Storage> = {}) {
	const methods = {
		getItem: (key: string) => store[key] ?? null,
		setItem: (key: string, value: string) => void (store[key] = value),
		removeItem: (key: string) => void delete store[key],
		...overrides
	};
	vi.stubGlobal('localStorage', Object.setPrototypeOf(store, methods));
}

beforeEach(async () => {
	store = {};
	stubStorage();
	vi.stubGlobal('navigator', {});
	vi.resetModules();
	storage = await import('./storage.ts');
});
afterEach(() => vi.unstubAllGlobals());

const deck = (name: string, id = 'k3x9abcd'): DeckDefinition => ({
	v: 1,
	id,
	name,
	translation: 'bsb',
	list: '',
	breaks: {},
	revision: 0
});
const full = () => {
	throw new DOMException('The quota has been exceeded.', 'QuotaExceededError');
};

it('lists saved decks by name, skipping what is not a deck', () => {
	storage.saveDeck(deck('B', 'bbbb'));
	storage.saveDeck(deck('A', 'aaaa'));
	store['bm.deck.cccc'] = '{"v":1,';
	store['bm.deck.dddd'] = JSON.stringify({ ...deck('D', 'dddd'), translation: 'niv' });
	store['other'] = '1';
	expect(storage.listDecks().map((d) => d.name)).toEqual(['A', 'B']);
	expect(storage.loadDeck('cccc')).toBeNull();
});

it('reads an export record only if it is complete', () => {
	const record = { labels: ['John 3:16'], guids: ['1'], name: 'A', at: 5 };
	storage.saveExport('aaaa', record);
	expect(storage.loadExport('aaaa')).toEqual(record);
	for (const bad of ['{', 'null', '[]', JSON.stringify({ ...record, guids: 'x' })]) {
		store['bm.export.aaaa'] = bad;
		expect(storage.loadExport('aaaa')).toBeNull();
	}
});

it('keeps decks for the visit when storage is full, and says they are not stored', () => {
	storage.saveDeck(deck('Old'));
	stubStorage({ setItem: full });
	storage.saveDeck(deck('New'));
	expect(storage.deckStored('k3x9abcd')).toBe(false);
	expect(storage.loadDeck('k3x9abcd')?.name).toBe('New');

	stubStorage(); // room again
	storage.saveDeck(deck('Newer'));
	expect(storage.deckStored('k3x9abcd')).toBe(true);
	expect(JSON.parse(store['bm.deck.k3x9abcd']).name).toBe('Newer');
});

it('works in memory when storage is blocked altogether', () => {
	vi.stubGlobal('localStorage', undefined);
	storage.saveDeck(deck('Memory'));
	expect(storage.listDecks().map((d) => d.name)).toEqual(['Memory']);
	storage.deleteDeck('k3x9abcd');
	expect(storage.listDecks()).toEqual([]);
});

it('takes a change made in another tab over a version that was never stored', () => {
	const tab = new EventTarget();
	vi.stubGlobal('addEventListener', tab.addEventListener.bind(tab));
	vi.stubGlobal('removeEventListener', tab.removeEventListener.bind(tab));
	const change = (key: string) => tab.dispatchEvent(Object.assign(new Event('storage'), { key }));
	const onchange = vi.fn();
	const stop = storage.watchDeck('k3x9abcd', onchange);

	stubStorage({ setItem: full });
	storage.saveDeck(deck('Mine'));
	store['bm.deck.k3x9abcd'] = JSON.stringify(deck('Theirs'));
	change('bm.deck.other');
	expect(onchange).not.toHaveBeenCalled();
	change('bm.deck.k3x9abcd');
	expect(onchange).toHaveBeenCalledOnce();
	expect(storage.loadDeck('k3x9abcd')?.name).toBe('Theirs');

	stop();
	change('bm.deck.k3x9abcd');
	expect(onchange).toHaveBeenCalledOnce();
});
