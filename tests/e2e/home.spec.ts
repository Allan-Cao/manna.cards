import { expect, test } from '@playwright/test';
import {
	chooseTranslation,
	newDeck,
	recordEvents,
	SAVED_DECK,
	shareLink,
	startDeck,
	storedNames
} from './decks.ts';

test('a new deck left untouched is not saved', async ({ page }) => {
	const events = await recordEvents(page);
	await newDeck(page);
	// Neither clearing storage in another tab nor sharing the deck is a change.
	const other = await page.context().newPage();
	await other.goto('/about');
	await other.evaluate(() => {
		localStorage.setItem('other', '1');
		localStorage.clear();
	});
	await shareLink(page);
	await expect(page).toHaveURL(/\/deck\/new$/);

	await page.goBack();
	await expect(page.getByRole('button', { name: 'New deck' })).toBeVisible();
	expect(await events()).toEqual([]);
	await page.goForward();
	await page.reload();
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	await expect(page.getByLabel('Passages')).toHaveValue('');
	expect(await events()).toEqual([]);
	expect(await page.evaluate(() => localStorage.length)).toBe(0);
});

test('a new deck is saved and counted once, at its first change', async ({ page }) => {
	const events = await recordEvents(page);
	await newDeck(page);
	const list = page.getByLabel('Passages');
	await list.focus();
	await page.keyboard.type('John 3:16', { delay: 20 });
	await expect(page).toHaveURL(SAVED_DECK);
	// The address changed under the typing, which goes on undisturbed.
	await expect(list).toBeFocused();
	await expect(list).toHaveValue('John 3:16');
	await expect(page.getByText('1 passage · 1 verse · 1 card')).toBeVisible();
	expect(await storedNames(page)).toEqual(['Memory verses']);
	expect(await events()).toEqual([['new-deck', { source: 'bsb' }]]);

	// Emptying it again does not delete it.
	await list.fill('');
	await page.goBack();
	await expect(page.getByRole('link', { name: /^Memory verses/ })).toContainText('0 passages');
});

test('a deck started here gets a number when its name is taken', async ({ page }) => {
	// Two unsaved decks with the same free name: the second to be saved takes the next one.
	const other = await page.context().newPage();
	await newDeck(page);
	await newDeck(other);
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(page).toHaveURL(SAVED_DECK);
	await other.getByLabel('Passages').fill('John 3:17');
	await expect(other.getByLabel('Name')).toHaveValue('Memory verses 2');

	await startDeck(page, 'Romans Road');
	await expect(page.getByLabel('Passages')).toHaveValue(/^# All have sinned\nRomans 3:23\n/);
	await startDeck(page, 'Romans Road');
	await expect(page.getByLabel('Name')).toHaveValue('Romans Road 2');
	// A name the person types is left alone.
	await page.getByLabel('Name').fill('Memory verses');
	await expect
		.poll(() => storedNames(page))
		.toEqual(['Memory verses', 'Memory verses', 'Memory verses 2', 'Romans Road']);
});

test('a new deck starts in the last translation chosen on a deck page', async ({ page }) => {
	const translation = page.getByLabel('Translation');
	await page.goto('/');
	await page.evaluate(() => localStorage.setItem('bm.translation', '"unknown"'));
	await newDeck(page);
	await expect(translation).toHaveText(/Berean Standard Bible/);

	// The LSV's license asks for its credit wherever the text is shown.
	await chooseTranslation(page, 'Literal Standard Version (LSV)');
	await expect(page.getByText(/copyright © 2020 Covenant Press/)).toBeVisible();

	// The choice alone saves the deck.
	await chooseTranslation(page, 'King James Version (KJV)');
	await expect(page).toHaveURL(SAVED_DECK);
	await newDeck(page);
	await expect(translation).toHaveText(/King James Version/);
	await startDeck(page, 'Romans Road');
	await expect(translation).toHaveText(/King James Version/);
});

test('a deck file opens, and another file is refused', async ({ page }) => {
	await page.goto('/');
	const input = page.getByLabel('Open a deck file…');
	await expect(input).toBeEnabled();
	const open = (name: string, content: object) =>
		input.setInputFiles({
			name,
			mimeType: 'application/json',
			buffer: Buffer.from(JSON.stringify(content))
		});
	await open('notes.json', { v: 2 });
	await expect(page.getByRole('alert')).toContainText('notes.json is not a deck file');

	await open('deck.json', {
		v: 1,
		id: 'filedeck1',
		name: 'From a file',
		translation: 'web',
		list: 'John 3:16',
		breaks: {},
		revision: 0
	});
	await page.getByRole('button', { name: 'Add this deck' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('From a file');
	await expect(page.getByLabel('Translation')).toHaveText(/World English Bible/);

	// The translation of someone's file is not a choice made here.
	await newDeck(page);
	await expect(page.getByLabel('Translation')).toHaveText(/Berean Standard Bible/);
});
