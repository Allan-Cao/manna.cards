import { expect, test, type Page } from '@playwright/test';
import {
	chooseTranslation,
	newDeck,
	recordEvents,
	SAVED_DECK,
	startDeck,
	storedNames
} from './decks.ts';

const starters = (page: Page, name: string) =>
	page.getByRole('region', { name }).getByRole('listitem');

test('a first visit offers ready-made decks, catechisms and a new deck', async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Memorize Scripture and catechisms'
	);
	await expect(page.getByRole('link', { name: 'Anki', exact: true })).toHaveAttribute(
		'href',
		'https://apps.ankiweb.net/'
	);
	await expect(page.getByRole('heading', { name: 'Your decks' })).toHaveCount(0);
	await expect(starters(page, 'Ready-made passages')).toHaveText([
		/Romans Road\s*5 passages/,
		/Old Testament verses\s*25 passages/,
		/New Testament verses\s*18 passages/
	]);
	await expect(starters(page, 'Catechisms')).toHaveText([
		/The Baptist Catechism for Children\s*145 questions/,
		/Westminster Shorter Catechism\s*107 questions/,
		/Compendium of the Heidelberg Catechism\s*74 questions/
	]);
	await expect(page.getByRole('link', { name: "Billy Graham's decision card" })).toHaveAttribute(
		'href',
		'https://billygrahamlibrary.org/decision-card/'
	);
});

test('a returning visitor sees their decks above the ready-made ones', async ({ page }) => {
	await startDeck(page, 'Romans Road');
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Your decks');
	await expect(starters(page, 'Ready-made passages')).toHaveCount(3);
	await expect(starters(page, 'Catechisms')).toHaveCount(3);
	const deck = page.getByRole('link', { name: /^Romans Road/ });
	await expect(deck).toContainText('BSB · 5 passages · not exported');
	await deck.click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('Romans Road');
});

for (const { row, name, field, list, source } of [
	{
		row: 'Romans Road',
		name: 'Romans Road',
		field: 'Passages',
		list: /^# All have sinned\nRomans 3:23\n/,
		source: 'bsb'
	},
	{
		row: 'Old Testament verses',
		name: 'Old Testament Memory Verses',
		field: 'Passages',
		list: /^Joshua 1:8\n/,
		source: 'bsb'
	},
	{
		row: 'New Testament verses',
		name: 'New Testament Memory Verses',
		field: 'Passages',
		list: /^Matthew 5:3-16\n/,
		source: 'bsb'
	},
	{
		row: 'The Baptist Catechism for Children',
		name: 'The Baptist Catechism for Children',
		field: 'Questions',
		list: /^# God, Man and Sin\n1-37\n/,
		source: 'bcc'
	},
	{
		row: 'Westminster Shorter Catechism',
		name: 'Westminster Shorter Catechism',
		field: 'Questions',
		list: /^1-107$/,
		source: 'wsc'
	},
	{
		row: 'Compendium of the Heidelberg Catechism',
		name: 'Compendium of the Heidelberg Catechism',
		field: 'Questions',
		list: /^# Introduction\n1\n/,
		source: 'hsc'
	}
]) {
	test(`“${row}” makes its deck and opens it`, async ({ page }) => {
		const events = await recordEvents(page);
		await startDeck(page, row);
		await expect(page.getByLabel('Name')).toHaveValue(name);
		await expect(page.getByLabel(field)).toHaveValue(list);
		await expect(page.getByLabel('Translation')).toHaveCount(field === 'Passages' ? 1 : 0);
		await expect.poll(events).toEqual([['new-deck', { source }]]);
	});
}

test('a new deck left untouched is not saved', async ({ page }) => {
	const events = await recordEvents(page);
	await newDeck(page);
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	await expect(page.getByLabel('Passages')).toHaveValue('');
	// Sharing it, or clearing storage in another tab, is no change either.
	await page.getByRole('button', { name: 'Share' }).click();
	await expect(page.getByLabel('Share link')).toHaveText(/\/open#/);
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	const other = await page.context().newPage();
	await other.goto('/about');
	await other.evaluate(() => {
		localStorage.setItem('other', '1');
		localStorage.clear();
	});
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	await expect(page).toHaveURL(/\/deck\/new$/);

	await page.goBack();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(
		'Memorize Scripture and catechisms'
	);
	expect(await events()).toEqual([]);
	await page.goForward();
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	await page.reload();
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	await expect(page.getByText('No cards yet.')).toBeVisible();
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
	await page.reload();
	await expect(list).toHaveValue('');
	await expect(page).toHaveURL(SAVED_DECK);
	await page.goBack();
	await expect(page.getByRole('link', { name: /^Memory verses/ })).toContainText('0 passages');
	await page.goForward();
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses');
	expect(await storedNames(page)).toEqual(['Memory verses']);
});

test('a new deck shared and added in another tab is one deck in both', async ({ page }) => {
	await newDeck(page);
	await page.getByRole('button', { name: 'Share' }).click();
	const link = page.getByLabel('Share link');
	await expect(link).toHaveText(/\/open#/);
	const url = (await link.textContent())!.trim();
	await page.getByRole('dialog').getByRole('button', { name: 'Close' }).click();
	const other = await page.context().newPage();
	await other.goto(url);
	await other.getByRole('button', { name: 'Add this deck' }).click();
	await expect(other).toHaveURL(SAVED_DECK);
	await expect(page).toHaveURL(other.url());
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(other.getByLabel('Passages')).toHaveValue('John 3:16');
	expect(await storedNames(page)).toEqual(['Memory verses']);
});

test('a translation alone is a change that saves a new deck', async ({ page }) => {
	const events = await recordEvents(page);
	await newDeck(page);
	await chooseTranslation(page, 'King James Version (KJV)');
	await expect(page).toHaveURL(SAVED_DECK);
	expect(await storedNames(page)).toEqual(['Memory verses']);
	expect(await events()).toEqual([['new-deck', { source: 'kjv' }]]);
});

test('a deck started here gets a number when its name is taken', async ({ page }) => {
	const retired = {
		v: 1,
		id: 'retired1',
		name: 'memory verses',
		translation: 'bsb',
		catechism: 'hc',
		list: '1',
		breaks: {},
		revision: 0
	};
	await page.goto('/');
	await page.evaluate(
		(def) => localStorage.setItem(`bm.deck.${def.id}`, JSON.stringify(def)),
		retired
	);
	await newDeck(page);
	await expect(page.getByLabel('Name')).toHaveValue('Memory verses 2');

	// Two tabs with the same free name: the second to be saved takes the next one.
	const other = await page.context().newPage();
	await newDeck(other);
	await expect(other.getByLabel('Name')).toHaveValue('Memory verses 2');
	await page.getByLabel('Passages').fill('John 3:16');
	await expect(page).toHaveURL(SAVED_DECK);
	await other.getByLabel('Passages').fill('John 3:17');
	await expect(other.getByLabel('Name')).toHaveValue('Memory verses 3');
	await expect(other).toHaveURL(SAVED_DECK);

	for (const name of ['Romans Road', 'Romans Road 2']) {
		await startDeck(page, 'Romans Road');
		await expect(page.getByLabel('Name')).toHaveValue(name);
	}
	for (const name of ['Westminster Shorter Catechism', 'Westminster Shorter Catechism 2']) {
		await startDeck(page, 'Westminster Shorter Catechism');
		await expect(page.getByLabel('Name')).toHaveValue(name);
	}
	// A name the person types is left alone.
	await page.getByLabel('Name').fill('Romans Road');
	await expect
		.poll(() => storedNames(page))
		.toEqual([
			'Memory verses 2',
			'Memory verses 3',
			'Romans Road',
			'Romans Road',
			'Romans Road 2',
			'Westminster Shorter Catechism',
			'memory verses'
		]);
});

test('a new deck starts in the last translation chosen on a deck page', async ({ page }) => {
	const events = await recordEvents(page);
	await newDeck(page);
	await expect(page.getByLabel('Translation')).toHaveText(/Berean Standard Bible/);
	// Nothing is exported yet, so the translation changes without a warning.
	await chooseTranslation(page, 'King James Version (KJV)');
	await expect(page.getByLabel('Translation')).toHaveText(/King James Version/);
	await expect(page.getByRole('alertdialog')).toHaveCount(0);

	await startDeck(page, 'Romans Road');
	await expect(page.getByLabel('Translation')).toHaveText(/King James Version/);
	await expect.poll(events).toEqual([['new-deck', { source: 'kjv' }]]);
	await newDeck(page);
	await expect(page.getByLabel('Translation')).toHaveText(/King James Version/);
});

test('an unknown remembered translation is ignored', async ({ page }) => {
	await page.addInitScript(() => localStorage.setItem('bm.translation', '"niv"'));
	await newDeck(page);
	await expect(page.getByLabel('Translation')).toHaveText(/Berean Standard Bible/);
});

test('a deck file opens, and another file is refused beside the button', async ({ page }) => {
	await page.goto('/');
	const input = page.getByLabel('Open a deck file…');
	await expect(input).toBeEnabled();
	const file = (name: string, text: string) => ({
		name,
		mimeType: 'application/json',
		buffer: Buffer.from(text)
	});
	await input.setInputFiles(file('notes.json', '{"v":2}'));
	await expect(page.getByRole('alert')).toContainText('notes.json is not a deck file');

	const deck = {
		v: 1,
		id: 'filedeck1',
		name: 'From a file',
		translation: 'web',
		list: 'John 3:16',
		breaks: {},
		revision: 0
	};
	await input.setInputFiles(file('deck.json', JSON.stringify(deck)));
	await page.getByRole('button', { name: 'Add this deck' }).click();
	await expect(page.getByRole('heading', { level: 1 })).toHaveText('From a file');
	await expect(page.getByLabel('Translation')).toHaveText(/World English Bible/);

	// The translation of someone's file is not a choice made here.
	await newDeck(page);
	await expect(page.getByLabel('Translation')).toHaveText(/Berean Standard Bible/);
});

test('the keyboard reaches both actions, then the ready-made decks', async ({ page }) => {
	await page.goto('/');
	const input = page.getByLabel('Open a deck file…');
	await expect(input).toBeEnabled();
	await input.focus();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'New deck' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(page.getByRole('button', { name: 'Romans Road' })).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page.getByLabel('Name')).toHaveValue('Romans Road');
});
