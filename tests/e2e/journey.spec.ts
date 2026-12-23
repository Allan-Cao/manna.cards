import { expect, test } from '@playwright/test';
import { exportDeck, newDeck, recordEvents, shareLink } from './decks.ts';

test('make, fix, export, update and share a deck', async ({ page, browser, browserName }) => {
	const events = await recordEvents(page);
	const list = page.getByLabel('Passages');
	const exportButton = page.getByRole('button', { name: 'Export for Anki' });

	await newDeck(page, 'Smoke deck', 'Psalm 23\nJohn 3:16-17\nJohn 99:1');
	await expect(page.getByText('Line 3:')).toBeVisible();
	await expect(exportButton).toBeDisabled();
	await list.fill('Psalm 23\nJohn 3:16-17');
	await expect(page.getByText('2 passages · 8 verses · 8 cards')).toBeVisible();
	await expect(page.getByText('Line 3:')).toHaveCount(0);

	const john = page.locator('article').filter({ hasText: 'John 3:16' }).first();
	await john.getByRole('button', { name: 'Adjust breaks' }).click();
	await page.getByRole('button', { name: 'Break after “loved”' }).click();
	await expect(page.getByText('2 passages · 8 verses · 9 cards')).toBeVisible();
	await page.getByRole('button', { name: 'Done' }).click();

	const first = await exportDeck(page);
	expect(first.filename).toBe('Smoke deck.apkg');
	expect(first.notes).toHaveLength(9);
	const part = first.notes.find((note) => note.fields.startsWith('John 3:16 (1/2)'))!;
	expect(part.fields).toContain('For God so loved');
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('Your deck is downloading')).toBeVisible();
	await expect(dialog.getByText('Changes since your last export')).toHaveCount(0);
	await dialog.getByRole('button', { name: 'Close' }).click();

	await list.fill('John 3:16-17\nRomans 8:38-39');
	await expect(page.getByText('2 passages · 4 verses · 5 cards')).toBeVisible();
	const second = await exportDeck(page);
	expect(second.notes).toHaveLength(5);
	expect(second.notes.map((note) => note.guid)).toContain(part.guid);
	await expect(dialog.getByText('Added: Romans 8:38-39')).toBeVisible();
	await expect(dialog.getByText('Removed: Psalm 23')).toBeVisible();
	await expect(dialog.getByText('2 cards added, 6 cards removed.', { exact: false })).toBeVisible();
	const search = dialog.getByLabel('Search for the old cards');
	await expect(search).toHaveText(/^tag:bm::[a-z0-9]+::\* -tag:bm::[a-z0-9]+::r2$/);
	const currentTag = (await search.textContent())!.trim().split(' -tag:')[1];
	expect(second.notes[0].tags).toContain(currentTag);
	expect(part.tags).not.toContain(currentTag);
	await dialog.getByRole('button', { name: 'Close' }).click();

	const exported = ['export-apkg', { source: 'bsb', passages: 2 }];
	expect(await events()).toEqual([['new-deck', { source: 'bsb' }], exported, exported]);

	const url = await shareLink(page);
	if (browserName === 'chromium') {
		// Only Chromium lets a test read the clipboard back.
		await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.getByRole('button', { name: 'Share' }).click();
		await dialog.getByRole('button', { name: 'Copy' }).click();
		await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
	}

	// This browser has the deck, so it is offered an update; a fresh one adds the deck.
	await page.goto(url);
	await expect(page.getByRole('button', { name: 'Update my copy' })).toBeVisible();
	const friend = await browser.newPage();
	await friend.goto(url);
	await friend.getByRole('button', { name: 'Add this deck' }).click();
	await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Smoke deck');
	await expect(friend.getByText('2 passages · 4 verses · 5 cards')).toBeVisible();

	await friend.goto('/open#not-a-deck');
	await expect(friend.getByRole('alert')).toContainText('damaged or incomplete');
	await friend.close();
});

test('analytics gets no deck id or deck name', async ({ page }) => {
	await newDeck(page, 'Private name');
	await expect(page).toHaveTitle(/Private name/);
	// Run the hook the analytics script tag names, as Umami does before it sends.
	const send = (payload: object) =>
		page.evaluate((payload) => {
			const script = document.querySelector<HTMLElement>('script[data-before-send]')!;
			const hook = Reflect.get(window, script.dataset.beforeSend!);
			return hook('event', payload);
		}, payload);
	const { origin, pathname } = new URL(page.url());
	expect(await send({ url: pathname, referrer: page.url(), title: await page.title() })).toEqual({
		url: '/deck/[id]',
		referrer: `${origin}/deck/[id]`
	});
	// An unsaved deck has no id to hide.
	expect(await send({ url: '/deck/new' })).toEqual({ url: '/deck/new' });
});
