/**
 * ESV text from the same-origin proxy, cached in memory only: Crossway's terms allow no more than
 * 500 verses held at once, and none stored on the device.
 *
 * Loads run one at a time, so one that waited asks only for what the others did not fetch, and
 * fetches nothing if its build is no longer wanted by then.
 */
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';
import type { BookId, BookText, Reference, StoredVerse } from '#lib/core/model.ts';
import {
	ESV_MAX_VERSES,
	esvBooks,
	esvQuery,
	esvVersesNeeded,
	parseEsvResponse,
	type EsvResponse
} from '#lib/core/sources/esv.ts';
import { versificationFor } from '#lib/core/versification.ts';

/** By verse id, least recently used first. Null: asked for, and not in the ESV. */
const cache = new Map<number, StoredVerse | null>();
let queue: Promise<unknown> = Promise.resolve();

function failure(status: number): string {
	if (status === 429) return 'The ESV service is busy. Try again in a minute.';
	if (status === 503) return 'ESV is not available here.';
	return `Could not load the ESV text (${status})`;
}

async function fetchPassage(q: string): Promise<Map<number, StoredVerse>> {
	let response: Response;
	try {
		response = await fetch(`${asset('api/esv/passage' as AssetPath)}?q=${encodeURIComponent(q)}`);
	} catch {
		throw new Error('Could not load the ESV text. Check your connection.');
	}
	if (!response.ok) throw new Error(failure(response.status));
	return parseEsvResponse((await response.json()) as EsvResponse);
}

export function loadEsv(
	refs: Reference[],
	wanted: () => boolean
): Promise<Record<BookId, BookText>> {
	const run = queue.then(async () => {
		const needed = esvVersesNeeded(refs, versificationFor('esv'));
		const missing = needed.filter((id) => !cache.has(id));
		if (missing.length) {
			if (!wanted()) throw new Error('Superseded by a newer build');
			// Nothing is kept when any request fails.
			const fetched = await Promise.all(esvQuery(missing).map(fetchPassage));
			const verses = new Map(fetched.flatMap((part) => [...part]));
			for (const id of missing) cache.set(id, verses.get(id) ?? null);
		}
		const used = needed.map((id): [number, StoredVerse | null] => [id, cache.get(id) ?? null]);
		for (const [id, verse] of used) {
			cache.delete(id);
			cache.set(id, verse);
		}
		for (const id of cache.keys()) {
			if (cache.size <= ESV_MAX_VERSES) break;
			cache.delete(id);
		}
		return esvBooks(used);
	});
	queue = run.catch(() => {});
	return run;
}
