import { expect, type Page } from '@playwright/test';

/** Opens an empty Bible deck with "New deck". Naming it is its first change, which saves it. */
export async function newDeck(page: Page, name?: string) {
	await page.goto('/');
	await page.getByRole('button', { name: 'New deck' }).click();
	await expect(page).toHaveURL(/\/deck\/new$/);
	if (!name) return;
	await page.getByLabel('Name').fill(name);
	await expect(page).toHaveURL(SAVED_DECK);
}

/** The address of a saved deck: ids have eight characters, so `/deck/new` does not match. */
export const SAVED_DECK = /\/deck\/[a-z0-9]{8}$/;

/** The names of the decks in this browser's storage. */
export function storedNames(page: Page): Promise<string[]> {
	return page.evaluate(() =>
		Object.keys(localStorage)
			.filter((key) => key.startsWith('bm.deck.'))
			.map((key) => JSON.parse(localStorage.getItem(key)!).name)
			.sort()
	);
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
