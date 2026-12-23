import { defineConfig, devices } from '@playwright/test';

// Setup: `npx playwright install chromium firefox`. Set BASE_URL to test a site that is already
// running instead of building one here.
const local = 'http://localhost:4173';

export default defineConfig({
	testDir: 'tests/e2e',
	use: { baseURL: process.env.BASE_URL ?? local },
	projects: [
		{ name: 'chromium', use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', use: { ...devices['Desktop Firefox'] } },
		// Opt-in: needs system libraries (`sudo npx playwright install-deps webkit`).
		...(process.env.WEBKIT ? [{ name: 'webkit', use: { ...devices['Desktop Safari'] } }] : [])
	],
	webServer: process.env.BASE_URL
		? undefined
		: {
				// ESV on, for tests/e2e/esv.spec.ts (which mocks the API).
				command: 'MANNA_ESV=1 npm run build && npm run preview -- --port 4173 --strictPort',
				url: local,
				reuseExistingServer: !process.env.CI,
				timeout: 120_000
			}
});
