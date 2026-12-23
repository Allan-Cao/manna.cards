import { describe, expect, it } from 'vitest';
import { cleanupSearch, diffExport, revisionTag } from './diff.ts';
import type { DeckDefinition } from './model.ts';

describe('diffExport', () => {
	it('takes everything as added on the first export', () => {
		expect(diffExport(null, { labels: ['A', 'B'], guids: ['1', '2', '3'] })).toEqual({
			firstExport: true,
			addedPassages: ['A', 'B'],
			insertedPassages: [],
			removedPassages: [],
			addedNotes: 3,
			removedNotes: 0
		});
	});

	it('lists what was added, inserted before an old passage, and removed', () => {
		const previous = { labels: ['A', 'B', 'C'], guids: ['1', '2', '3', '4'] };
		const next = { labels: ['X', 'B', 'Y', 'A', 'Z'], guids: ['2', '1', '9'] };
		expect(diffExport(previous, next)).toEqual({
			firstExport: false,
			addedPassages: ['X', 'Y', 'Z'],
			insertedPassages: ['X', 'Y'],
			removedPassages: ['C'],
			addedNotes: 1,
			removedNotes: 2
		});
	});
});

it('searches for the notes of the deck without the tag of its current revision', () => {
	const def = { id: 'k3x9', revision: 4 } as DeckDefinition;
	expect(revisionTag(def)).toBe('bm::k3x9::r4');
	expect(cleanupSearch(def)).toBe('tag:bm::k3x9::* -tag:bm::k3x9::r4');
});
