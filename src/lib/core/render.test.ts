import { describe, expect, it } from 'vitest';
import type { Line } from './model.ts';
import { escapeHtml, hintLines, renderLines } from './render.ts';

const line = (text: string, extra: Partial<Line> = {}): Line => ({ text, indent: 0, ...extra });

describe('renderLines', () => {
	it('gives each line its classes, escaped, and the first one the verse number', () => {
		const lines = [
			line('a < b', { paragraph: true }), // nothing is above it, so no gap
			line('c & "d"', { indent: 1, paragraph: true }),
			line('e', { indent: 3 }),
			line('Selah', { selah: true })
		];
		expect(renderLines(lines, 16)).toBe(
			'<div class="line"><span class="vn">16</span>a &lt; b</div>' +
				'<div class="line i1 para">c &amp; &quot;d&quot;</div>' +
				'<div class="line i3">e</div>' +
				'<div class="line selah">Selah</div>'
		);
		expect(renderLines([line('A Psalm of David.', { title: true })])).toBe(
			'<div class="line title">A Psalm of David.</div>'
		);
	});
});

describe('escapeHtml', () => {
	it('escapes each special character once', () => {
		expect(escapeHtml('"&lt;>')).toBe('&quot;&amp;lt;&gt;');
	});
});

describe('hintLines', () => {
	it.each([
		['punctuation around a word', '“Trust in the LORD, (lean not!)”', '“T i t L, (l n!)”'],
		['an apostrophe inside a word', 'God’s glory', 'G g'],
		['joined words', 'well-being truth—the One—“Holy', 'w-b t—t O—“H'],
		['numerals, kept whole', '153 fish, 144,000 sealed', '153 f, 144,000 s'],
		['a word with no letters', 'a — b', 'a — b'],
		['letters beyond ASCII', 'Élan  𝒳y', 'É 𝒳']
	])('%s', (_, text, hint) => {
		expect(hintLines([line(text)])).toEqual([line(hint)]);
	});

	it('keeps the line structure and leaves out Selah', () => {
		const second = { indent: 1, paragraph: true } as const;
		expect(
			hintLines([line('The LORD'), line('the God', second), line('Selah', { selah: true })])
		).toEqual([line('T L'), line('t G', second)]);
	});
});
