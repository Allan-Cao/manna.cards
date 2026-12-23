import { describe, expect, it } from 'vitest';
import {
	chapterStartIds,
	referenceOf,
	verseId,
	versificationFromMeta
} from './build-esv-versification.ts';
import { BOOKS } from '../src/lib/core/books.ts';

const counts = Object.fromEntries(BOOKS.map((b) => [b.id, 1]));

describe('esv versification', () => {
	it('names a verse id', () => {
		expect(referenceOf(verseId(42, 3, 16))).toBe('John 3:16');
	});

	it('lists chapter starts in canon order', () => {
		expect(chapterStartIds({ ...counts, GEN: 2 }).slice(0, 3)).toEqual([1001001, 1002001, 2001001]);
	});

	it('reads verse counts from passage_meta and rejects a wrong or extra chapter', () => {
		const metas = BOOKS.map((_, i) => ({
			chapter_start: [verseId(i, 1, 1), verseId(i, 1, 7)] as [number, number],
			next_chapter:
				i < 65 ? ([verseId(i + 1, 1, 1), verseId(i + 1, 1, 7)] as [number, number]) : null
		}));
		expect(versificationFromMeta(counts, metas).GEN).toEqual([7]);
		expect(() => versificationFromMeta(counts, metas.slice(1))).toThrow(/unexpected chapter_start/);
		metas[0].next_chapter = [verseId(0, 2, 1), verseId(0, 2, 5)];
		expect(() => versificationFromMeta(counts, metas)).toThrow(/more than 1 chapters/);
	});
});
