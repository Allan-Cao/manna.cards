import { describe, expect, it } from 'vitest';
import { BOOKS, findBook } from './books.ts';

describe('findBook', () => {
	it('finds each of the 66 books by its id, name and every alias, none of them shared', () => {
		expect(new Set(BOOKS.map((b) => b.id)).size).toBe(66);
		for (const book of BOOKS) {
			// 'Jud' could be Judges, so Jude is the one book not found by its id.
			const id = book.id === 'JUD' ? [] : [book.id];
			for (const text of [...id, book.name, ...book.aliases]) {
				expect(findBook(text), text).toBe(book);
			}
		}
	});

	it.each([
		['PSALMS', 'PSA'],
		['Gen.', 'GEN'],
		['Phlm', 'PHM'],
		['Song  of   Songs', 'SNG'],
		['  1   Jn.  ', '1JN'],
		['1John', '1JN'],
		['i john', '1JN'],
		['First John', '1JN'],
		['1st John', '1JN'],
		['II Timothy', '2TI'],
		['Third John', '3JN']
	])('reads %j as %s', (input, id) => {
		expect(findBook(input)?.id).toBe(id);
	});

	it.each(['Jud', 'Ph', 'Ez', 'Jo', 'Co', '', 'Hezekiah', '4 John', 'John 3'])(
		'does not guess at %j',
		(input) => {
			expect(findBook(input)).toBeUndefined();
		}
	);
});
