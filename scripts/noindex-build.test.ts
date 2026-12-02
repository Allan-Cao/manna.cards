import { describe, expect, it } from 'vitest';
import { withNoindex } from './noindex-build.ts';

describe('withNoindex', () => {
	it('appends a catch-all noindex rule to existing headers', () => {
		const out = withNoindex('/_app/immutable/*\n  Cache-Control: immutable\n');
		expect(out).toBe(
			'/_app/immutable/*\n  Cache-Control: immutable\n\n/*\n  X-Robots-Tag: noindex\n'
		);
	});

	it('works when there is no headers file or it lacks a trailing newline', () => {
		expect(withNoindex('')).toBe('/*\n  X-Robots-Tag: noindex\n');
		expect(withNoindex('/a\n  X: 1')).toBe('/a\n  X: 1\n\n/*\n  X-Robots-Tag: noindex\n');
	});
});
