import { expect, test } from '@playwright/test';
import { unzipSync } from 'fflate';
import { readFile } from 'node:fs/promises';
import type { Download, Page } from '@playwright/test';

async function exportDeck(page: Page): Promise<Uint8Array> {
	const download: Promise<Download> = page.waitForEvent('download');
	await page.getByRole('button', { name: 'Export for Anki' }).click();
	const file = await download;
	// Playwright's WebKit turns spaces in the suggested name into underscores, even for a bare
	// <a download="Smoke deck.apkg">, so compare with spaces and underscores treated alike.
	expect(file.suggestedFilename().replaceAll('_', ' ')).toBe('Smoke deck.apkg');
	return new Uint8Array(await readFile((await file.path())!));
}

test('make, fix, export, update and share a deck', async ({ page, browser, browserName }) => {
	await page.goto('/');
	await page.getByLabel('Name').fill('Smoke deck');
	await page.getByRole('button', { name: 'Create deck' }).click();
	await expect(page).toHaveURL(/\/deck\/[a-z0-9]+$/);

	// An invalid line is reported with its line number and blocks the export.
	const list = page.getByLabel('Passages');
	await list.fill('Psalm 23\nJohn 3:16-17\nJohn 99:1');
	await expect(page.getByText('Line 3:')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Export for Anki' })).toBeDisabled();

	await list.fill('Psalm 23\nJohn 3:16-17');
	await expect(page.getByText('2 passages · 8 verses · 8 cards')).toBeVisible();
	await expect(page.getByText('Line 3:')).toHaveCount(0);

	// A manual break splits John 3:16 into two cards.
	const john = page.locator('article').filter({ hasText: 'John 3:16' }).first();
	await john.getByRole('button', { name: 'Adjust breaks' }).click();
	await page.getByRole('button', { name: 'Break after “loved”' }).click();
	await expect(page.getByText('2 passages · 8 verses · 9 cards')).toBeVisible();
	await expect(page.getByText('John 3:16 (1/2)')).toBeVisible();
	await page.getByRole('button', { name: 'Done' }).click();

	const first = await exportDeck(page);
	expect(String.fromCharCode(first[0], first[1])).toBe('PK');
	const files = unzipSync(first);
	expect(Object.keys(files).sort()).toEqual(['collection.anki2', 'media']);
	const collection = files['collection.anki2'];
	expect(collection.length).toBeGreaterThan(10_000);
	expect(new TextDecoder().decode(collection.slice(0, 15))).toBe('SQLite format 3');
	const dialog = page.getByRole('dialog');
	await expect(dialog.getByText('Your deck is downloading')).toBeVisible();
	await expect(dialog.getByText('Changes since your last export')).toHaveCount(0);
	// New cards a day: a static note with a link to Anki's guide, no input.
	await expect(dialog.getByRole('heading', { name: 'New cards a day' })).toBeVisible();
	await expect(dialog.getByRole('spinbutton')).toHaveCount(0);
	await expect(dialog.getByText('We suggest 5.')).toBeVisible();
	await expect(dialog.getByText('Leave the import options as they are.')).toBeVisible();
	await expect(dialog.getByText('This deck', { exact: true })).toBeVisible();
	await expect(dialog.getByText('presets')).toHaveCount(0);
	const guide = dialog.getByRole('link', { name: 'Anki’s guide to daily limits' });
	await expect(guide).toHaveAttribute(
		'href',
		'https://docs.ankiweb.net/deck-options.html#daily-limits'
	);
	await expect(guide).toHaveAttribute('target', '_blank');
	await dialog.getByRole('button', { name: 'Close' }).click();

	// Remove Psalm 23, add Romans 8:38-39, export again.
	await list.fill('John 3:16-17\nRomans 8:38-39');
	await expect(page.getByText('2 passages · 4 verses · 5 cards')).toBeVisible();
	await exportDeck(page);
	await expect(dialog.getByText('Changes since your last export')).toBeVisible();
	await expect(dialog.getByText('Added: Romans 8:38-39')).toBeVisible();
	await expect(dialog.getByText('Removed: Psalm 23')).toBeVisible();
	await expect(dialog.getByText('2 cards added, 6 cards removed.', { exact: false })).toBeVisible();
	await expect(dialog.getByLabel('Search for the old cards')).toHaveText(
		/^tag:bm::[a-z0-9]+::\* -tag:bm::[a-z0-9]+::r2$/
	);
	await expect(dialog.getByText('Check that it finds 6 cards.')).toBeVisible();
	await dialog.getByRole('button', { name: 'Close' }).click();

	// Share link: the same browser is offered an update, a fresh one adds the deck.
	await page.getByRole('button', { name: 'Share' }).click();
	const link = page.getByLabel('Share link');
	await expect(link).toHaveText(/\/open#[A-Za-z0-9_-]+$/);
	const url = (await link.textContent())!.trim();
	if (browserName === 'chromium') {
		// Only Chromium lets a test read the clipboard back.
		await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
		await page.getByRole('dialog').getByRole('button', { name: 'Copy' }).click();
		await expect(page.getByRole('dialog').getByRole('button', { name: 'Copied' })).toBeVisible();
		expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(url);
	}
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();

	await page.goto(url);
	await expect(page.getByRole('button', { name: 'Update my copy' })).toBeVisible();
	await page.getByRole('button', { name: 'Keep mine' }).click();
	await expect(page).toHaveURL(/\/deck\//);

	const friend = await browser.newPage();
	await friend.goto(url);
	await friend.getByRole('button', { name: 'Add this deck' }).click();
	await expect(friend.getByRole('heading', { level: 1 })).toHaveText('Smoke deck');
	await expect(friend.getByText('2 passages · 4 verses · 5 cards')).toBeVisible();

	await friend.goto('/open#not-a-deck');
	await expect(friend.getByRole('alert')).toContainText('damaged or incomplete');
});

test('the changelog shows the latest changes and loads earlier ones on scroll', async ({
	page
}) => {
	// A short viewport keeps the end of the first batch out of view until we scroll.
	await page.setViewportSize({ width: 400, height: 300 });
	await page.goto('/changelog');
	const changes = page.getByRole('region', { name: 'Changes' });
	await expect(changes.getByRole('listitem')).toHaveCount(10);
	await expect(changes.getByText('Added the about page and share links.')).toHaveCount(0);
	await changes.getByRole('listitem').last().scrollIntoViewIfNeeded();
	await page.mouse.wheel(0, 2000);
	await expect(changes.getByText('Added the about page and share links.')).toBeVisible();
});

test('every page has the footer', async ({ page }) => {
	for (const path of ['/', '/about', '/changelog']) {
		await page.goto(path);
		const footer = page.getByRole('contentinfo');
		await expect(footer.getByRole('link', { name: 'MIT License' })).toHaveAttribute(
			'href',
			'https://github.com/Allan-Cao/manna.cards'
		);
		await expect(footer.getByRole('link', { name: 'Bible and catechism texts' })).toHaveAttribute(
			'href',
			'/about#texts'
		);
		await expect(footer.getByRole('link', { name: 'Privacy policy' })).toHaveAttribute(
			'href',
			'https://fidelistech.ca/privacy-policy/'
		);
	}
});

test('an LSV deck carries the CC BY-SA credit in its description', async ({ page }) => {
	await page.goto('/');
	await page.getByLabel('Name').fill('Smoke deck');
	await page.getByLabel('Translation').click();
	await page.getByRole('option', { name: 'Literal Standard Version (LSV)' }).click();
	await page.getByRole('button', { name: 'Create deck' }).click();
	await expect(page).toHaveURL(/\/deck\/[a-z0-9]+$/);
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(page.getByText('1 passage · 1 verse · 1 card')).toBeVisible();
	await expect(page.getByText('copyright © 2020 Covenant Press')).toBeVisible();

	const files = unzipSync(await exportDeck(page));
	const collection = new TextDecoder().decode(files['collection.anki2']);
	expect(collection).toContain('copyright © 2020 Covenant Press');
	expect(collection).toContain('https://creativecommons.org/licenses/by-sa/4.0/');
	expect(collection).toContain('John 3:16 · <a href="https://lsvbible.com">LSV</a>');
});

test('analytics gets no deck id or deck name', async ({ page }) => {
	await page.goto('/about');
	const sent = await page.evaluate(() =>
		(
			window as unknown as { mannaBeforeSend(type: string, payload: object): object }
		).mannaBeforeSend('event', { url: '/deck/abc123', title: 'My deck · manna.cards' })
	);
	expect(sent).toEqual({ url: '/deck/[id]' });
});

test('exporting a deck is counted once', async ({ page }) => {
	// Stands in for the Umami script, which leaves an existing window.umami in place.
	await page.route('https://analytics.fidelistech.ca/**', (route) => route.abort());
	await page.addInitScript(() => {
		const events: unknown[] = [];
		Object.assign(window, { events, umami: { track: (...args: unknown[]) => events.push(args) } });
	});
	await page.goto('/');
	await page.getByLabel('Name').fill('Smoke deck');
	await page.getByRole('button', { name: 'Create deck' }).click();
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(page.getByText('1 passage · 1 verse · 1 card')).toBeVisible();
	await exportDeck(page);
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { events: unknown[] }).events))
		.toEqual([
			['new-deck', { source: 'bsb' }],
			['export-apkg', { source: 'bsb', passages: 1 }]
		]);
});

test('the about page says what is recorded and where to write', async ({ page }) => {
	await page.goto('/about');
	await expect(
		page.getByRole('button', { name: 'What does the site record about my visit?' })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'allan@fidelistech.ca' })).toHaveAttribute(
		'href',
		'mailto:allan@fidelistech.ca?subject=manna.cards%20feedback'
	);
});
