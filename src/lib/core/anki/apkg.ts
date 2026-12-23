/**
 * Writes a DeckBuild as a legacy Anki package (.apkg): a zip holding `collection.anki2` (SQLite,
 * collection schema 11) and a `media` file with `{}`. The same build gives the same bytes.
 *
 * What Anki does on import (26.09, checked by scripts/anki-import-check.py):
 * - Notes are matched by guid. One with a later `mod` has its fields and tags replaced in place,
 *   and its cards keep their scheduling. Existing cards are never touched, not even their order.
 * - Decks are matched by name and get their own id. A renamed deck becomes a second deck, which
 *   takes the new cards; existing cards stay where they are.
 */
import { strToU8, zipSync } from 'fflate';
import type { Database, SqlJsStatic } from 'sql.js';
import type { DeckBuild } from '../model.ts';
import { FIELD_NAMES, MODEL_ID, noteTypeJson } from './notetype.ts';

const SCHEMA = `
CREATE TABLE col (
	id integer primary key, crt integer not null, mod integer not null, scm integer not null,
	ver integer not null, dty integer not null, usn integer not null, ls integer not null,
	conf text not null, models text not null, decks text not null, dconf text not null,
	tags text not null
);
CREATE TABLE notes (
	id integer primary key, guid text not null, mid integer not null, mod integer not null,
	usn integer not null, tags text not null, flds text not null, sfld integer not null,
	csum integer not null, flags integer not null, data text not null
);
CREATE TABLE cards (
	id integer primary key, nid integer not null, did integer not null, ord integer not null,
	mod integer not null, usn integer not null, type integer not null, queue integer not null,
	due integer not null, ivl integer not null, factor integer not null, reps integer not null,
	lapses integer not null, left integer not null, odue integer not null, odid integer not null,
	flags integer not null, data text not null
);
CREATE TABLE revlog (
	id integer primary key, cid integer not null, usn integer not null, ease integer not null,
	ivl integer not null, lastIvl integer not null, factor integer not null, time integer not null,
	type integer not null
);
CREATE TABLE graves (usn integer not null, oid integer not null, type integer not null);
CREATE INDEX ix_notes_usn on notes (usn);
CREATE INDEX ix_cards_usn on cards (usn);
CREATE INDEX ix_revlog_usn on revlog (usn);
CREATE INDEX ix_cards_nid on cards (nid);
CREATE INDEX ix_cards_sched on cards (did, queue, due);
CREATE INDEX ix_revlog_cid on revlog (cid);
CREATE INDEX ix_notes_csum on notes (csum);
`;

/** Id of Anki's own Default deck and Default preset. */
const DEFAULT_ID = 1;
/** Every package uses the same id, as Anki matches decks by name. */
const DECK_ID = 1700000000200;
/**
 * Id of the "manna.cards" deck options preset. Keep it: Anki matches presets by id, creates one it
 * has not seen and never updates it afterwards. So a user's own changes are safe, and changing the
 * preset takes a new id, which leaves users with both. Ids below the millisecond-timestamp range
 * are mapped onto the user's Default preset. Imported only with "Import any deck presets" on.
 */
export const MANNA_CONF_ID = 1700000000124;

function deckJson(id: number, name: string, mod: number, desc = '', confId = DEFAULT_ID) {
	return {
		id,
		name,
		mod,
		usn: -1,
		desc,
		dyn: 0,
		conf: confId,
		collapsed: false,
		browserCollapsed: false,
		extendNew: 0,
		extendRev: 0,
		newToday: [0, 0],
		revToday: [0, 0],
		lrnToday: [0, 0],
		timeToday: [0, 0]
	};
}

function deckConfJson(id: number, name: string, mod: number, perDay: number) {
	return {
		id,
		name,
		mod,
		usn: 0,
		maxTaken: 60,
		autoplay: true,
		timer: 0,
		replayq: true,
		dyn: false,
		new: {
			bury: false,
			delays: [1, 10],
			initialFactor: 2500,
			ints: [1, 4, 0],
			order: 1,
			perDay
		},
		rev: { bury: false, ease4: 1.3, ivlFct: 1, maxIvl: 36500, perDay: 200, hardFactor: 1.2 },
		lapse: { delays: [10], leechAction: 1, leechFails: 8, minInt: 1, mult: 0 }
	};
}

function writeCollection(db: Database, build: DeckBuild): void {
	const t = build.exportedAt;
	const conf = {
		activeDecks: [DECK_ID],
		curDeck: DECK_ID,
		curModel: MODEL_ID,
		newSpread: 0,
		nextPos: build.notes.length,
		sortType: 'noteFld',
		sortBackwards: false,
		addToCur: true,
		collapseTime: 1200,
		timeLim: 0,
		estTimes: true,
		dueCounts: true,
		schedVer: 2
	};
	const decks = {
		[DEFAULT_ID]: deckJson(DEFAULT_ID, 'Default', t),
		[DECK_ID]: deckJson(DECK_ID, build.deckName, t, build.description, MANNA_CONF_ID)
	};
	db.run('INSERT INTO col VALUES (1, ?, ?, ?, 11, 0, 0, 0, ?, ?, ?, ?, ?)', [
		t,
		t * 1000,
		t * 1000,
		JSON.stringify(conf),
		JSON.stringify({ [MODEL_ID]: noteTypeJson(DECK_ID) }),
		JSON.stringify(decks),
		JSON.stringify({
			[DEFAULT_ID]: deckConfJson(DEFAULT_ID, 'Default', 0, 20),
			[MANNA_CONF_ID]: deckConfJson(MANNA_CONF_ID, 'manna.cards', t, 3)
		}),
		'{}'
	]);
}

/**
 * Note and card ids are `exportedAt * 1000 + position`: like Anki's own, and increasing in order.
 * They only need to be unique within the package, as Anki replaces an id that is taken.
 */
function writeNotes(db: Database, { notes, tag, exportedAt }: DeckBuild): void {
	if (new Set(notes.map((n) => n.guid)).size < notes.length) throw new Error('Duplicate guid');
	const insertNote = db.prepare("INSERT INTO notes VALUES (?, ?, ?, ?, -1, ?, ?, ?, 0, 0, '')");
	const insertCard = db.prepare(
		"INSERT INTO cards VALUES (?, ?, ?, 0, ?, -1, 0, 0, ?, 0, 0, 0, 0, 0, 0, 0, 0, '')"
	);
	notes.forEach(({ guid, fields }, i) => {
		const id = exportedAt * 1000 + i;
		const flds = FIELD_NAMES.map((name) => fields[name]).join('\x1f');
		insertNote.run([id, guid, MODEL_ID, exportedAt, ` ${tag} `, flds, fields.Reference]);
		insertCard.run([id, id, DECK_ID, exportedAt, i]);
	});
}

export function writeApkg(build: DeckBuild, SQL: SqlJsStatic): Uint8Array {
	const db = new SQL.Database();
	try {
		db.run(SCHEMA);
		writeCollection(db, build);
		writeNotes(db, build);
		const mtime = new Date(build.exportedAt * 1000);
		return zipSync({
			'collection.anki2': [db.export(), { mtime }],
			media: [strToU8('{}'), { mtime }]
		});
	} finally {
		db.close();
	}
}
