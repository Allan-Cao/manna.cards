import { expect, test } from '@playwright/test';
import { deleteDeck, exportDeck, newDeck, SAVED_DECK, shareLink, storedNames } from './decks.ts';

test('a deck open in two tabs follows the changes made in the other', async ({ page }) => {
	await newDeck(page, 'Editor deck', 'John 3:16');
	await expect(page.getByText('1 passage · 1 verse · 1 card')).toBeVisible();
	const other = await page.context().newPage();
	await other.goto(page.url());
	await expect(other.getByText('1 passage · 1 verse · 1 card')).toBeVisible();

	// A change in one tab shows in the other and is not undone by its next change.
	await other.getByLabel('Name').fill('Renamed');
	await other.getByLabel('Name').pressSequentially(' elsewhere', { delay: 50 }); // spaces are not trimmed away
	await expect(page.getByLabel('Name')).toHaveValue('Renamed elsewhere');
	await page.getByLabel('Passages').fill('John 3:16\nJohn 3:17');
	await expect(other.getByText('2 passages · 2 verses · 2 cards')).toBeVisible();
	await expect(other.getByLabel('Name')).toHaveValue('Renamed elsewhere');

	// Each export takes a new revision, whichever tab it is made in.
	expect((await exportDeck(other)).notes[0].tags).toMatch(/::r1\b/);
	expect((await exportDeck(page)).notes[0].tags).toMatch(/::r2\b/);

	// A deck deleted in one tab is not saved again by the other, which goes back to the list.
	await deleteDeck(other, 'Renamed elsewhere');
	await expect(page).toHaveURL(/\/$/);
	expect(await storedNames(page)).toEqual([]);
});

test('a new deck shared and added in another tab is one deck in both', async ({ page }) => {
	await newDeck(page);
	const url = await shareLink(page);
	const other = await page.context().newPage();
	await other.goto(url);
	await other.getByRole('button', { name: 'Add this deck' }).click();
	await expect(other).toHaveURL(SAVED_DECK);
	await expect(page).toHaveURL(other.url());
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(other.getByLabel('Passages')).toHaveValue('John 3:16');
	expect(await storedNames(page)).toEqual(['Memory verses']);
});
