<script lang="ts">
	import '@fontsource-variable/figtree/wght.css';
	import '@fontsource/averia-serif-libre/latin-700.css';
	import './layout.css';
	import favicon from '#lib/assets/favicon.svg';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { focus, link, muted } from '#lib/ui/styles.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<svelte:head>
	<link rel="icon" href={favicon} type="image/svg+xml" />
	<link rel="icon" href="/favicon-32.png" type="image/png" sizes="32x32" />
	<link rel="icon" href="/favicon.ico" sizes="48x48" />
	<link rel="apple-touch-icon" href="/apple-touch-icon.png" />
	<link rel="manifest" href="/manifest.webmanifest" />
	<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)" />
	<meta name="theme-color" content="#171412" media="(prefers-color-scheme: dark)" />
	<!-- Routes without their own <Meta> (the 404 shell) fall back to the site name. -->
	{#if page.status === 404}<title>manna.cards</title>{/if}
</svelte:head>

<div class="flex min-h-screen flex-col">
	<header class="border-b border-line dark:border-line-dark">
		<nav
			class="mx-auto flex max-w-[1180px] items-baseline justify-between gap-4 px-4 py-3"
			aria-label="Main"
		>
			<a href={resolve('/')} class="rounded font-heading text-lg font-bold tracking-tight {focus}">
				manna.cards
			</a>
			<div class="flex gap-4">
				<a href={resolve('/about')} class="text-sm {link}">About</a>
				<a href={resolve('/changelog')} class="text-sm {link}">Changelog</a>
			</div>
		</nav>
	</header>
	<div class="flex-1">
		{@render children()}
	</div>
	<footer class="border-t border-line dark:border-line-dark">
		<p class="mx-auto max-w-[1180px] px-4 py-6 text-sm {muted}">
			<a href="{resolve('/about')}#texts" class={link}>Bible and catechism texts</a> are public
			domain or used by permission. Code released under the
			<a href="https://github.com/Allan-Cao/manna.cards" class={link}>MIT License</a>.
			<a href="https://fidelistech.ca/privacy-policy/" class={link}>Privacy policy</a>.
		</p>
	</footer>
</div>
