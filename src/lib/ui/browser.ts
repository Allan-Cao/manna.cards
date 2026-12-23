/** The browser side of the core: fetching the texts, writing the .apkg, saving files. */
import { asset } from '$app/paths';
import type { AssetPath } from '$app/types';
import { writeApkg } from '#lib/core/anki/apkg.ts';
import { buildDeck, type Loaders } from '#lib/core/build.ts';
import type { CatechismText } from '#lib/core/catechisms.ts';
import { cleanDeckName } from '#lib/core/deckdef.ts';
import { cleanupSearch, diffExport } from '#lib/core/diff.ts';
import type { BookText, DeckDefinition } from '#lib/core/model.ts';
import type { SqlJsStatic } from 'sql.js';
import { loadEsv } from './esv.ts';
import { loadExport, saveExport } from './storage.ts';

const files = new Map<string, Promise<unknown>>();

/** A static text file, fetched once. `path` is built from ids, so the type checker cannot list it. */
function loadJson<T>(path: string, what: string): Promise<T> {
	let file = files.get(path) as Promise<T> | undefined;
	if (!file) {
		file = fetch(asset(path as AssetPath)).then((response) => {
			if (!response.ok) throw new Error(`Could not load the ${what} (${response.status})`);
			return response.json();
		});
		file.catch(() => files.delete(path)); // try again next time
		files.set(path, file);
	}
	return file;
}

/** `wanted` says whether the build is still needed, so that a replaced one fetches no ESV text. */
export function loaders(wanted: () => boolean = () => true): Loaders {
	return {
		async books(translation, ids, refs) {
			if (translation === 'esv') {
				if (!__ESV_ENABLED__) throw new Error('The ESV is not available here.');
				return loadEsv(refs, wanted);
			}
			const load = (id: string) =>
				loadJson<BookText>(`text/${translation}/${id}.json`, 'Bible text');
			return Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await load(id)])));
		},
		catechism: (id) => loadJson<CatechismText>(`catechisms/${id}.json`, 'catechism')
	};
}

let sql: Promise<SqlJsStatic> | undefined;

/** sql.js and its WASM file are fetched on the first export only. */
function loadSql(): Promise<SqlJsStatic> {
	sql ??= Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm-browser.wasm?url')]).then(
		([{ default: init }, { default: wasm }]) => init({ locateFile: () => wasm })
	);
	sql.catch(() => (sql = undefined));
	return sql;
}

/** A file name from the deck name, without characters file systems refuse. */
export function fileName(name: string, extension: string): string {
	return `${cleanDeckName(name).replace(/[\\/:*?"<>|]+/g, '-')}.${extension}`;
}

export function downloadFile(name: string, data: BlobPart, type: string): void {
	const url = URL.createObjectURL(new Blob([data], { type }));
	const a = Object.assign(document.createElement('a'), { href: url, download: name });
	document.body.append(a);
	a.click();
	a.remove();
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** A .json file that the home page can open again. */
export function downloadDeckFile(def: DeckDefinition): void {
	downloadFile(fileName(def.name, 'json'), JSON.stringify(def, null, '\t'), 'application/json');
}

export interface ExportReport {
	fileName: string;
	changes: ReturnType<typeof diffExport>;
	search: string;
	/** The name the deck had at the previous export, when it differs. */
	renamedFrom: string | null;
}

/** Builds and downloads the package for `def` (revision already bumped) and records the export. */
export async function exportDeck(def: DeckDefinition): Promise<ExportReport> {
	const exportedAt = Math.floor(Date.now() / 1000);
	const [result, SQL] = await Promise.all([buildDeck(def, loaders(), exportedAt), loadSql()]);
	if (result.errors.length)
		throw new Error('Some lines of the list have mistakes. Fix them first.');
	if (result.limitErrors.length) throw new Error(result.limitErrors.join(' '));
	if (result.build.notes.length === 0) {
		throw new Error(`The list has no ${def.catechism ? 'questions' : 'passages'} yet.`);
	}
	const bytes = writeApkg(result.build, SQL);
	const name = fileName(def.name, 'apkg');
	downloadFile(name, bytes as Uint8Array<ArrayBuffer>, 'application/octet-stream');

	const previous = loadExport(def.id);
	const next = {
		labels: result.groups.flatMap((g) => g.items).map((section) => section.label),
		guids: result.build.notes.map((n) => n.guid)
	};
	const deckName = result.build.deckName;
	saveExport(def.id, { ...next, name: deckName, at: Date.now() });
	return {
		fileName: name,
		changes: diffExport(previous, next),
		search: cleanupSearch(def),
		renamedFrom: previous && previous.name !== deckName ? previous.name : null
	};
}
