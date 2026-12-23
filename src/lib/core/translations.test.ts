import { describe, expect, it } from 'vitest';
import { offeredTranslation, offeredTranslations } from './translations.ts';

describe('offered translations', () => {
	it('include the ESV only where it is enabled', () => {
		expect(offeredTranslations(false).map((t) => t.id)).toEqual(['bsb', 'web', 'kjv', 'lsv']);
		expect(offeredTranslations(true).map((t) => t.id)).toContain('esv');
	});

	it('replace a remembered one that is unknown or not offered with the BSB', () => {
		expect(offeredTranslation('kjv', false)).toBe('kjv');
		expect(offeredTranslation('esv', true)).toBe('esv');
		for (const value of ['esv', 'niv', 'toString', null, {}]) {
			expect(offeredTranslation(value, false)).toBe('bsb');
		}
	});
});
