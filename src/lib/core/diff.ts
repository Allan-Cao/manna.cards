/**
 * What changed between two exports, and the Anki search that finds notes left over from removed
 * passages (Anki never deletes notes on import).
 */

import type { DeckDefinition } from './model.ts';

interface Snapshot {
	labels: string[];
	guids: string[];
}

/** `previous` is the snapshot saved at the last export, or null if there was none. */
export function diffExport(previous: Snapshot | null, next: Snapshot) {
	const before = previous ?? { labels: [], guids: [] };
	const added = (from: string[], to: string[]) => {
		const old = new Set(from);
		return to.filter((x) => !old.has(x));
	};
	const addedPassages = added(before.labels, next.labels);
	const lastOld = next.labels.findLastIndex((label) => before.labels.includes(label));
	return {
		firstExport: previous === null,
		addedPassages,
		/** Added before a passage Anki already has: it keeps the old cards' order, so these come late. */
		insertedPassages: addedPassages.filter((label) => next.labels.indexOf(label) < lastOld),
		removedPassages: added(next.labels, before.labels),
		addedNotes: added(before.guids, next.guids).length,
		removedNotes: added(next.guids, before.guids).length
	};
}

/** Put on every note of an export, so older revisions can be told apart. */
export function revisionTag(def: DeckDefinition): string {
	return `bm::${def.id}::r${def.revision}`;
}

/** Anki search for this deck's notes from earlier revisions, i.e. those no longer in the list. */
export function cleanupSearch(def: DeckDefinition): string {
	return `tag:bm::${def.id}::* -tag:${revisionTag(def)}`;
}
