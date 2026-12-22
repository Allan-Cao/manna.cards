import { expect, type Page } from '@playwright/test';

/** Makes an empty Bible deck with "New deck", then names it on the deck page. */
export async function newDeck(page: Page, name?: string) {
	await page.goto('/');
	await page.getByRole('button', { name: 'New deck' }).click();
	await expect(page).toHaveURL(/\/deck\/[a-z0-9]+$/);
	if (name) await page.getByLabel('Name').fill(name);
}

/** Starts one of the home page's ready-made decks or catechisms. */
export async function startDeck(page: Page, row: string) {
	await page.goto('/');
	await page.getByRole('button', { name: row }).click();
	await expect(page).toHaveURL(/\/deck\/[a-z0-9]+$/);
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
