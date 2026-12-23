import { expect, test } from '@playwright/test';
import { deflateRawSync } from 'node:zlib';
import { deleteDeck, exportDeck, newDeck, recordEvents, startDeck, storedNames } from './decks.ts';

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

test('a deck for a retired catechism is explained and can be deleted', async ({ page }) => {
	const deck = {
		v: 1,
		id: 'oldhc123',
		name: 'memory verses',
		translation: 'bsb',
		catechism: 'hc',
		list: '1-3',
		breaks: {},
		revision: 2
	};
	await page.goto(`/open#${deflateRawSync(JSON.stringify(deck)).toString('base64url')}`);
	await expect(page.getByRole('alert')).toContainText(
		'This deck uses the Heidelberg Catechism, which manna.cards no longer offers.'
	);
	await expect(page.getByText('Its cards stay in Anki.')).toBeVisible();

	await page.evaluate(
		(def) => localStorage.setItem(`bm.deck.${def.id}`, JSON.stringify(def)),
		deck
	);
	const unavailable = page.getByText('The Heidelberg Catechism is no longer available');
	await page.goto(`/deck/${deck.id}`);
	await expect(unavailable).toBeVisible();

	// Its name still counts as taken, whatever its case.
	await newDeck(page);
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses 2');

	await page.goto('/');
	await expect(unavailable).toBeVisible();
	await deleteDeck(page, deck.name);
	await expect(unavailable).toHaveCount(0);
	expect(await storedNames(page)).toEqual([]);
});
