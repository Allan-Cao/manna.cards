// See https://svelte.dev/docs/kit/types#app.d.ts
// for information about these interfaces
declare global {
	/** Compile-time flag (vite `define`): the ESV translation is only enabled on the preview site. */
	const __ESV_ENABLED__: boolean;

	interface Window {
		/** Umami tracker; absent when blocked or on a host outside data-domains. */
		umami?: { track(event: string, data?: Record<string, string | number | boolean>): void };
	}

	namespace App {
		// interface Error {}
		// interface Locals {}
		// interface PageData {}
		// interface PageState {}
		// interface Platform {}
	}
}

export {};
