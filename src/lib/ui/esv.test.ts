// Made-up text only: the ESV is copyrighted.
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { parseReference } from '#lib/core/refs.ts';
import { versificationFor } from '#lib/core/versification.ts';

vi.mock('$app/paths', () => ({ asset: (path: string) => `/${path}` }));

let loadEsv: typeof import('./esv.ts').loadEsv;
let queries: string[];
let status: number;

beforeEach(async () => {
	[queries, status] = [[], 200];
	vi.stubGlobal('fetch', async (url: string) => {
		const q = new URL(url, 'http://localhost').searchParams.get('q')!;
		queries.push(q);
		if (status !== 200) return new Response('', { status });
		const parsed = q.split(',').map((part) => {
			const [first, last = first] = part.split('-').map(Number);
			return [first, last];
		});
		const passages = parsed.map(([first, last]) => {
			// Like the ESV, answers a request for Matthew 17:21 alone with the verse before it.
			if (first === 40017021) return '  [20] A neighbour.\n';
			const ids = Array.from({ length: last - first + 1 }, (_, i) => first + i);
			return `  ${ids.map((id) => `[${id % 1000}] Verse ${id}.`).join(' ')}\n`;
		});
		return Response.json({ parsed, passages });
	});
	vi.resetModules(); // a new cache
	({ loadEsv } = await import('./esv.ts'));
});
afterEach(() => vi.unstubAllGlobals());

const load = (list: string, wanted = true) =>
	loadEsv([parseReference(list, versificationFor('esv'))], () => wanted);

it('fetches only the verses it does not have, waiting for the load before', async () => {
	const [, books] = await Promise.all([load('John 3:16'), load('John 3:16-18')]);
	expect(books.JHN.chapters[2].map((v) => v.lines[0].text)).toEqual([
		'Verse 43003016.',
		'Verse 43003017.',
		'Verse 43003018.'
	]);
	await load('John 3:17');
	expect(queries).toEqual(['43003016', '43003017-43003018']);
});

it('remembers that a verse is omitted, and keeps none it did not ask for', async () => {
	expect(await load('Matthew 17:21')).toEqual({});
	expect(await load('Matthew 17:21')).toEqual({});
	await load('Matthew 17:20');
	expect(queries).toEqual(['40017021', '40017020']);
});

it('holds at most 500 verses, dropping the least recently used', async () => {
	await load('John 3:16');
	await load('John 3:17');
	await load('John 3:16');
	await load('Genesis 1:1-20:3'); // 499 verses
	queries = [];
	await load('John 3:16');
	expect(queries).toEqual([]);
	await load('John 3:17');
	expect(queries).toEqual(['43003017']);
});

it('keeps nothing of a failed load, and goes on to the next', async () => {
	status = 429;
	await expect(load('John 3:16')).rejects.toThrow('The ESV service is busy');
	status = 200;
	await load('John 3:16');
	expect(queries).toEqual(['43003016', '43003016']);
});

it('fetches nothing for a build that is no longer wanted, unless it has the text', async () => {
	await expect(load('John 3:16', false)).rejects.toThrow('Superseded');
	expect(queries).toEqual([]);
	await load('John 3:16');
	expect((await load('John 3:16', false)).JHN).toBeDefined();
});
