import { expect, test } from '@playwright/test';
import { exportDeck, recordEvents, startDeck } from './decks.ts';

test('make a catechism deck, move a break in a long answer and export it', async ({ page }) => {
	const events = await recordEvents(page);
	await startDeck(page, 'Westminster Shorter Catechism');
	await expect.poll(events).toEqual([['new-deck', { source: 'wsc' }]]);
	await expect(page.getByLabel('Questions')).toHaveValue('1-107');
	await expect(page.getByLabel('Translation')).toHaveCount(0);

	await page.getByLabel('Questions').fill('1\n31');
	await expect(page.getByText('2 questions · 3 cards')).toBeVisible();
	const card = (reference: string) =>
		page.locator('article').filter({ has: page.getByText(reference, { exact: true }) });

	// Move the break: add one after “whereby,” and remove the automatic one.
	await card('WSC 31 (1/2)').getByRole('button', { name: 'Adjust breaks' }).click();
	await page.getByRole('button', { name: 'Break after “whereby,”' }).click();
	await expect(page.getByText('2 questions · 4 cards')).toBeVisible();
	await page.getByRole('button', { name: 'Remove the break after “Christ,”', exact: true }).click();
	await expect(page.getByText('2 questions · 3 cards')).toBeVisible();

	await page.reload();
	await expect(page.getByText('2 questions · 3 cards')).toBeVisible();
	await expect(card('WSC 31 (2/2)')).toContainText('convincing us of our sin and misery');

	const { notes } = await exportDeck(page);
	expect(notes).toHaveLength(3);
	expect(notes[1].fields).toContain('WSC 31 (1/2)');
	expect(notes[1].fields).toContain("Effectual calling is the work of God's Spirit, whereby,");

	await page.goto('/');
	await expect(page.getByText(/WSC · 2 questions · exported/)).toBeVisible();
});
