/** Newest first. */
export const changelog: { date: string; notes: string[] }[] = [
	{
		date: '2026-12-21',
		notes: [
			'The home page now lists your decks, ready-made passages and catechisms. Names and translations are chosen on the deck page.',
			'The Baptist Catechism is no longer offered. Cards already in Anki stay there.',
			'Decks now come with a limit of 3 new cards a day. Turn on “Import any deck presets” when you import to use it.'
		]
	},
	{
		date: '2026-11-26',
		notes: [
			'Added the Literal Standard Version (LSV), by Covenant Press under CC BY-SA 4.0. Decks in it carry the credit and license in their description.',
			'Added the Romans Road as a ready-made deck: five verses on sin, love, and salvation, in the order they are usually learned.',
			'The export window says how to set new cards a day in Anki, and suggests 5.'
		]
	},
	{
		date: '2026-11-23',
		notes: [
			"Added the Westminster Assembly's Scripture proofs to the Shorter Catechism, from its 1649 printing.",
			'Long catechism answers are split into parts like long verses, and you can move the breaks.',
			'The site works better on phones: the deck editor has tabs, and each deck on the home page has a menu.',
			"Added the Compendium of the Heidelberg Catechism (74 questions), in Archibald Laidlie's public-domain translation as printed in 1860.",
			'Added the Baptist Catechism for Children (145 questions), by permission of Fairview Baptist Church.'
		]
	},
	{
		date: '2026-11-20',
		notes: [
			'Added catechism decks: the Westminster Shorter Catechism and the Baptist Catechism.',
			'Renamed the site to manna.cards.',
			'Added a link to the Billy Graham decision card.'
		]
	},
	{
		date: '2026-11-16',
		notes: ['The tab title follows the deck name when you rename it.']
	},
	{
		date: '2026-11-15',
		notes: ['Decks follow changes made in another tab, and warn when they cannot be saved.']
	},
	{
		date: '2026-11-14',
		notes: [
			'manna.cards now runs entirely in your browser.',
			'Added the about page and share links.'
		]
	}
];

export const planned: string[] = ['More translations, including the ESV.'];
