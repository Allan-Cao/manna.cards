import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: { runes: true },
			// The app shell, for unknown paths and (through static/_redirects) the deck pages.
			adapter: adapter({ fallback: '404.html' })
		})
	],
	test: {
		environment: 'node',
		include: ['src/lib/{core,ui}/**/*.test.ts', 'scripts/**/*.test.ts'],
		expect: { requireAssertions: true }
	}
});
