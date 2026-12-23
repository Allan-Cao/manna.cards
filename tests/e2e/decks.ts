import { expect, type Page } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import initSqlJs from 'sql.js';

/** The address of a saved deck: ids have eight characters, so `/deck/new` does not match. */
export const SAVED_DECK = /\/deck\/[a-z0-9]{8}$/;

/** Opens an empty Bible deck with "New deck". Naming it is its first change, which saves it. */
export async function newDeck(page: Page, name?: string, passages?: string) {
	await page.goto('/');
	await page.getByRole('button', { name: 'New deck' }).click();
	await expect(page).toHaveURL(/\/deck\/new$/);
	if (!name) return;
	await page.getByLabel('Name').fill(name);
	await expect(page).toHaveURL(SAVED_DECK);
	if (passages) await page.getByLabel('Passages').fill(passages);
}

/** Starts one of the home page's ready-made decks or catechisms. */
export async function startDeck(page: Page, row: string) {
	await page.goto('/');
	// Not the "Options for …" button of a saved deck with that name.
	await page.getByRole('button', { name: new RegExp(`^${row}`) }).click();
	await expect(page).toHaveURL(SAVED_DECK);
}

/** Chooses the deck's translation on the deck page, by its full name in the picker. */
export async function chooseTranslation(page: Page, name: string) {
	await page.getByLabel('Translation').click();
	await page.getByRole('option', { name }).click();
}

/** Deletes a deck from the home page. */
export async function deleteDeck(page: Page, name: string) {
	await page.goto('/');
	await page.getByRole('button', { name: `Options for ${name}` }).click();
	await page.getByRole('menuitem', { name: 'Delete' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Delete' }).click();
}

/** Opens the Share dialog, reads its link and closes it. */
export async function shareLink(page: Page): Promise<string> {
	await page.getByRole('button', { name: 'Share' }).click();
	const link = page.getByLabel('Share link');
	await expect(link).toHaveText(/\/open#[\w-]+$/);
	const url = (await link.textContent())!.trim();
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	return url;
}

/** Exports the deck on the page and reads the notes in the downloaded .apkg. */
export async function exportDeck(page: Page) {
	const download = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export for Anki' }).click();
	const file = await download;
	const files = unzipSync(new Uint8Array(await readFile((await file.path())!)));
	const db = new (await initSqlJs()).Database(files['collection.anki2']);
	const rows = db.exec('select guid, tags, flds from notes order by id')[0].values;
	db.close();
	return {
		// Playwright's WebKit turns spaces in the suggested name into underscores.
		filename: file.suggestedFilename().replaceAll('_', ' '),
		notes: rows.map(([guid, tags, fields]) => ({
			guid: String(guid),
			tags: String(tags),
			fields: String(fields)
		}))
	};
}

/** The names of the decks in this browser's storage. */
export function storedNames(page: Page): Promise<string[]> {
	return page.evaluate(() =>
		Object.keys(localStorage)
			.filter((key) => key.startsWith('bm.deck.'))
			.map((key) => JSON.parse(localStorage.getItem(key)!).name)
			.sort()
	);
}

/**
 * Records analytics events, standing in for the Umami script, which leaves an existing
 * window.umami in place. Call before opening a page; the events are those of the current page load.
 */
export async function recordEvents(page: Page): Promise<() => Promise<unknown[]>> {
	await page.route('https://analytics.fidelistech.ca/**', (route) => route.abort());
	await page.addInitScript(() => {
		const events: unknown[] = [];
		Object.assign(window, { events, umami: { track: (...args: unknown[]) => events.push(args) } });
	});
	return () => page.evaluate(() => (window as unknown as { events: unknown[] }).events);
}
