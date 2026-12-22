# manna.cards

[manna.cards](https://manna.cards) is a website that makes [Anki](https://apps.ankiweb.net/) flash cards for memorizing Scripture. You type a list of Bible passages or choose a catechism, it builds a deck file (`.apkg`), and you import that into Anki. When you change the list later and import again, Anki updates the cards you already have and keeps your progress.

Decks are built in your browser. There is no account, and decks are saved only in the browser that made them.

## The cards

- One card per verse. The front shows the reference and the verse before it, dimmed, as a lead-in. The back shows the verse.
- Each verse is asked once. A verse of more than about 30 words is split into two or three cards at its strongest punctuation, and you can move the breaks in the editor.
- Poetry keeps its lines and indents. Psalm titles are shown above the first verse and are not asked. Selah is shown but is not part of the hint.
- A catechism deck asks each question, with the question on the front. An answer of more than about 30 words is split into parts the same way, and each part's card shows the question and the part before it. A card already in Anki for a whole answer becomes the card for its first part, keeping its progress; the later parts are added as new cards.
- A first-letter hint is behind a "Hint" link on the front.
- Cards use Anki's own font, colours and night mode.

## Using it

1. On the home page, choose a ready-made list of passages or a catechism, or "New deck" to make your own. The deck page has the deck's name, translation and list. Type passages one per line: `Psalm 23`, `John 3:16-18`, `John 14:1-3, 6`. A line starting with `#` is a heading. Mistakes are reported with their line number. A catechism deck starts with every question.
2. Check the cards in the preview. "Adjust breaks" on a verse or catechism answer lets you choose where it is split.
3. "Export for Anki" downloads the deck. Open the file with Anki and turn on "Import any deck presets" in the import options, which sets the deck to 3 new cards a day (Anki's own default is 20). The other options are right as they are.

To update a deck, change the list and export again. The export window says what was added and removed. Anki never deletes cards when importing, so when passages were removed the window also gives a search to paste into Anki's browser that finds the old cards.

Two things to know about Anki:

- Anki finds a deck by its name. If you rename a deck here, rename it in Anki too before importing, otherwise new cards go to a second deck.
- Anki keeps the order of cards it already has, so new cards from a passage added in the middle of the list can come up out of list order.

"Share" gives a link (or a file) that holds the deck's list. Whoever opens it gets their own copy, and can update it from a newer link later.

## Privacy

The live site counts visits and a few actions (such as creating or exporting a deck) with [Umami](https://umami.is/), which sets no cookies and runs on servers run by Fidelis Technology, the site owner's company. Your passage lists, deck names and share links are not sent. Umami does not store your IP address, but the analytics server's access logs keep it for up to about 90 days. See the [privacy policy](https://fidelistech.ca/privacy-policy/) and the tracking code in [src/app.html](src/app.html).

## Translations

| Translation                    | Terms                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------ |
| Berean Standard Bible (BSB)    | Public domain                                                                                    |
| World English Bible (WEB)      | Public domain                                                                                    |
| King James Version (KJV)       | Public domain outside the United Kingdom                                                         |
| Literal Standard Version (LSV) | Copyright © 2020 Covenant Press, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |

All four come from [eBible.org](https://ebible.org/).

## Catechisms

- Westminster Shorter Catechism (WSC)
- The Baptist Catechism for Children (BCC)
- Compendium of the Heidelberg Catechism (HSC)

## Development

Requires Node 24 or newer (npm 11).

```bash
npm install
npm run dev   # dev server
npm test      # unit tests
npm run build # static site into build/
```

- [Development](docs/development.md): all commands, the layout, tests and the Anki import check.
- [Deploying](docs/deploying.md): deploy commands and the ESV preview.

## License

The code is under the MIT License (see [LICENSE](LICENSE)). The texts have their own terms:

- BSB and WEB are public domain. "World English Bible" is a trademark of eBible.org.
- KJV is public domain outside the United Kingdom.
- LSV is copyright © 2020 Covenant Press, licensed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Decks that use it carry that credit and are shared under the same license.
- The Westminster Shorter Catechism is public domain, from [Creeds.json](https://github.com/NonlinearFruit/Creeds.json). The Shorter Catechism's proofs are from the London printing of 1649, as transcribed by the [Text Creation Partnership](https://github.com/textcreationpartnership/A80320).
- The Baptist Catechism for Children is © 2023 Cross & Crown Press, used by permission of Fairview Baptist Church. The MIT License does not cover it.
- The Compendium of the Heidelberg Catechism (Faukelius, 1608), translated by Archibald Laidlie (1767), as printed in the Reformed Protestant Dutch Church's Psalms and Hymns (1860), is public domain.
