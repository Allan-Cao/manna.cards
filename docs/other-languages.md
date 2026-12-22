# Bibles in other languages

Not being worked on. These are notes from December 2026 for anyone who wants to pick it up. Check the terms again before relying on them.

A translation needs to be:

- in the language as it is spoken and written today, since the decks are for learners;
- complete, with a known translator or publisher;
- licensed for hosting the full text on the site and in this repository. Permission to quote (often up to 500 verses) is not enough.

| Language | Candidate                                      | Status                                                                                                                                                                      |
| -------- | ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chinese  | 当代译本 (Chinese Contemporary Bible), Biblica | CC BY-SA 4.0, on eBible.org as [`cmncbs`](https://ebible.org/cmncbs/copyright.htm) and [`cmncbt`](https://ebible.org/cmncbt/copyright.htm). Needs a fluent reader's review. |
| French   | Segond 21                                      | Needs permission from the Société Biblique de Genève.                                                                                                                       |
| Spanish  | NBLA                                           | Needs permission from the [Lockman Foundation](https://www.lockman.org/permission-to-quote-copyright-trademark-information/).                                               |
| Japanese | 新改訳2017                                     | Needs [permission](https://www.seisho.or.jp/application/).                                                                                                                  |
| Japanese | フリーダム・バイブル                           | Public domain, on eBible.org as [`jpnm`](https://ebible.org/find/details.php?id=jpnm). Marked as a draft; the translator is not named.                                      |
| Korean   | 새번역, 새한글성경                             | Needs a license from the [Korean Bible Society](https://www.bskorea.or.kr/bbs/content.php?co_id=subpage2_3_4_2), including for non-commercial use.                          |

No permission has been requested for any of these.

## Code changes needed

- **All languages:** book names, reference parsing and card labels per translation (`books.ts` and `refs.ts` assume English), and a `lang` attribute on card text.
- **French:** hints for elided words (`l'Éternel`), and spaces before punctuation. Some translations number psalm titles as verses.
- **Korean:** new word limits for splitting verses.
- **Chinese and Japanese:** splitting and hints that do not rely on spaces between words.
- **Chinese (`cmncbs`, `cmncbt`):** 134 merged verses, such as 3-4, and the USFM `\pn` marker.

Another option is to let people paste text from a Bible they own, so the site hosts nothing.
