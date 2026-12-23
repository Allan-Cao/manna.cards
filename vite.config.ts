import tailwindcss from '@tailwindcss/vite';
import { loadEnv } from 'vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { ESV_PATH, handleEsv } from './worker/esv.ts';

// ESV is a preview-only translation: on in dev unless MANNA_ESV=0, in builds only with MANNA_ESV=1.
function esvEnabled(command: 'build' | 'serve', mode: string): boolean {
	if (mode === 'test') return false;
	return command === 'serve' ? process.env.MANNA_ESV !== '0' : process.env.MANNA_ESV === '1';
}

export default defineConfig(({ command, mode }) => ({
	define: { __ESV_ENABLED__: JSON.stringify(esvEnabled(command, mode)) },
	plugins: [
		{
			// Dev twin of worker/index.ts. The key (ESV= in .env) stays server-side.
			name: 'manna-esv-dev',
			configureServer(server) {
				const key = loadEnv(mode, process.cwd(), '').ESV;
				server.middlewares.use(async (req, res, next) => {
					if (!req.url?.startsWith(ESV_PATH)) return next();
					const host = req.headers.host ?? 'localhost';
					const headers = new Headers();
					for (const [k, v] of Object.entries(req.headers)) {
						if (typeof v === 'string') headers.set(k, v);
					}
					const request = new Request(`http://${host}${req.url}`, { method: req.method, headers });
					const response = await handleEsv(request, key);
					res.statusCode = response.status;
					response.headers.forEach((v, k) => res.setHeader(k, v));
					res.end(Buffer.from(await response.arrayBuffer()));
				});
			}
		},
		tailwindcss(),
		sveltekit({
			compilerOptions: { runes: true },
			// The app shell, for unknown paths and (through static/_redirects) the deck pages.
			adapter: adapter({ fallback: '404.html' })
		})
	],
	test: {
		environment: 'node',
		include: ['src/lib/{core,ui}/**/*.test.ts', 'scripts/**/*.test.ts', 'worker/**/*.test.ts'],
		expect: { requireAssertions: true }
	}
}));
