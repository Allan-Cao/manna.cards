import { expect, test, type Page } from '@playwright/test';
import { chooseTranslation, newDeck, recordEvents, startDeck } from './decks.ts';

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
		row: 'New deck',
		name: 'Memory verses',
		field: 'Passages',
		list: /^$/,
		source: 'bsb'
	},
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
