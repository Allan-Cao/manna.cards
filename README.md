# manna.cards

[manna.cards](https://manna.cards) makes [Anki](https://apps.ankiweb.net/) flash cards for memorizing Scripture. List Bible passages or choose a catechism, export a deck (`.apkg`) and import it into Anki. Change the list later, import again, and your cards keep their progress.

Everything runs in your browser. There is no account, and decks are saved only in the browser that made them.

## Cards

- One card per verse. The front shows the reference and the verse before it; you recite the verse. A first-letter hint is one click away.
- Verses over about 30 words are split into two or three cards at their strongest punctuation. You can move the breaks.
- Catechism decks work the same way: the question is on the front.

## Updating a deck in Anki

- Turn on "Import any deck presets" when importing. It sets 3 new cards a day instead of Anki's 20.
- Anki matches decks by name. If you rename a deck here, rename it in Anki first, or new cards go to a second deck.
- Anki never deletes cards on import. The export window gives a search that finds the ones you removed.

## Development

Needs Node 24 or newer.

```bash
npm install
npm run dev
npm test
```

See [docs/development.md](docs/development.md) for the layout, the rules that protect existing Anki decks, and deploying.

## Licenses

The code is [MIT](LICENSE). The texts have their own terms:

| Text                                         | Terms                                                                                                                                                                                                   |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Berean Standard Bible (BSB)                  | Public domain                                                                                                                                                                                           |
| World English Bible (WEB)                    | Public domain. "World English Bible" is a trademark of eBible.org                                                                                                                                       |
| King James Version (KJV)                     | Public domain outside the United Kingdom                                                                                                                                                                |
| Literal Standard Version (LSV)               | © 2020 Covenant Press, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Decks that use it carry the credit and the same license                                                         |
| Westminster Shorter Catechism (WSC)          | Public domain, from [Creeds.json](https://github.com/NonlinearFruit/Creeds.json). Proofs from the 1649 London printing ([Text Creation Partnership](https://github.com/textcreationpartnership/A80320)) |
| The Baptist Catechism for Children (BCC)     | © 2023 Cross & Crown Press. Used by permission of Fairview Baptist Church; the MIT License does not cover it                                                                                            |
| Compendium of the Heidelberg Catechism (HSC) | Public domain. Faukelius (1608), tr. Laidlie (1767), as printed in 1860                                                                                                                                 |

The Bible translations come from [eBible.org](https://ebible.org/).

The live site counts visits and a few actions with [Umami](https://umami.is/), without cookies. Lists, deck names and share links are never sent.
