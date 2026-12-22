<script lang="ts">
	import Meta from '#lib/ui/Meta.svelte';
	import { SITE_NAME, SITE_ORIGIN } from '#lib/ui/site.ts';
	import { DropdownMenu } from 'bits-ui';
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import {
		CATECHISMS,
		defaultQuestionList,
		withArticle,
		type CatechismId
	} from '#lib/core/catechisms.ts';
	import {
		encodeShare,
		freeDeckName,
		newDeck,
		parseDeckDefinition,
		RetiredCatechismError
	} from '#lib/core/deckdef.ts';
	import { passageCount } from '#lib/core/editor.ts';
	import type { DeckDefinition } from '#lib/core/model.ts';
	import { TRANSLATIONS } from '#lib/core/translations.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { downloadDeckFile } from '#lib/ui/browser.ts';
	import ShareDialog from '#lib/ui/ShareDialog.svelte';
	import {
		deleteDeck,
		listDecks,
		listRetiredDecks,
		loadExport,
		loadTranslation,
		savedDeckNames,
		saveDeck,
		type RetiredDeck
	} from '#lib/ui/storage.ts';
	import { button, focus, link, muted, primary } from '#lib/ui/styles.ts';
	import ot from '../../presets/ot.txt?raw';
	import nt from '../../presets/nt.txt?raw';
	import romansRoad from '../../presets/romans-road.txt?raw';

	let decks = $state<DeckDefinition[]>([]);
	/** Decks for a catechism that is no longer offered: listed so they can be deleted. */
	let retired = $state<RetiredDeck[]>([]);
	/** The page is prerendered: until it is running here, its buttons would do nothing or reload. */
	let ready = $state(false);
	onMount(() => {
		decks = listDecks();
		retired = listRetiredDecks();
		ready = true;
	});

	let deleting = $state<{ id: string; name: string } | null>(null);
	let sharing = $state<DeckDefinition | null>(null);
	/** Until the page runs here it cannot know, so the prerendered page greets a first visit. */
	const hasDecks = $derived(decks.length > 0 || retired.length > 0);
	const menuItem = `flex min-h-11 cursor-default items-center rounded px-3 text-sm data-highlighted:text-accent data-highlighted:underline dark:data-highlighted:text-accent-dark ${focus}`;
	const rowList =
		'divide-y divide-line rounded-lg border border-line dark:divide-line-dark dark:border-line-dark';
	/** A row's name and its details, which wrap under the name when they do not fit beside it. */
	const rowContent = `group flex flex-wrap items-baseline justify-between gap-x-6 rounded-lg px-4 py-3 ${focus}`;
	const rowName =
		'min-w-0 font-medium break-words group-hover:text-accent group-hover:underline dark:group-hover:text-accent-dark';
	let fileError = $state('');

	function exported(def: DeckDefinition): string {
		const at = loadExport(def.id)?.at;
		return at ? `exported ${new Date(at).toLocaleDateString()}` : 'not exported';
	}

	function summary(def: DeckDefinition): string {
		const n = passageCount(def);
		if (def.catechism) {
			return `${CATECHISMS[def.catechism].short} · ${n} ${n === 1 ? 'question' : 'questions'}`;
		}
		return `${TRANSLATIONS[def.translation].short} · ${n} ${n === 1 ? 'passage' : 'passages'}`;
	}

	function create(name: string, list: string, catechism?: CatechismId) {
		// A catechism deck has no Bible text, so its translation is never shown or used.
		const translation = catechism ? 'bsb' : loadTranslation();
		const def = { ...newDeck(freeDeckName(name, savedDeckNames()), translation, catechism), list };
		saveDeck(def);
		window.umami?.track('new-deck', { source: catechism ?? translation });
		goto(resolve('/deck/[id]', { id: def.id }));
	}

	const passageDecks = [
		{ name: 'Romans Road', deckName: 'Romans Road', list: romansRoad },
		{ name: 'Old Testament verses', deckName: 'Old Testament Memory Verses', list: ot },
		{ name: 'New Testament verses', deckName: 'New Testament Memory Verses', list: nt }
	].map(({ name, deckName, list }) => ({
		name,
		count: `${passageCount({ ...newDeck(deckName, 'bsb'), list })} passages`,
		start: () => create(deckName, list)
	}));

	/** A catechism deck starts with every question, under its section headings if it has them. */
	const catechismDecks = Object.values(CATECHISMS).map(({ id, name, count }) => ({
		name,
		count: `${count} questions`,
		start: () => create(name, defaultQuestionList(id), id)
	}));

	/** A deck file goes through /open, so a deck that is already here is handled the same way. */
	async function openFile(event: Event & { currentTarget: HTMLInputElement }) {
		const file = event.currentTarget.files?.[0];
		event.currentTarget.value = '';
		if (!file) return;
		fileError = '';
		try {
			const def = parseDeckDefinition(JSON.parse(await file.text()));
			goto(resolve(`/open#${await encodeShare(def)}`));
		} catch (e) {
			if (e instanceof RetiredCatechismError) {
				fileError = `${file.name}: ${e.message}`;
				return;
			}
			fileError = `${file.name} is not a deck file: ${e instanceof Error ? e.message : e}`;
		}
	}

	const jsonLd = JSON.stringify([
		{ '@context': 'https://schema.org', '@type': 'WebSite', name: SITE_NAME, url: SITE_ORIGIN },
		{
			'@context': 'https://schema.org',
			'@type': 'WebApplication',
			name: SITE_NAME,
			url: SITE_ORIGIN,
			applicationCategory: 'EducationalApplication',
			operatingSystem: 'Any',
			isAccessibleForFree: true,
			offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
		}
	]).replaceAll('<', '\\u003c');
	const jsonLdTag = '<script type="application/ld+json">' + jsonLd + '</scr' + 'ipt>';
</script>

<Meta
	title="manna.cards"
	path="/"
	description="Make free Anki flash cards for memorizing Scripture and catechisms. Start from a ready-made deck or type your own list of Bible passages."
/>
<svelte:head>
	<!-- eslint-disable-next-line svelte/no-at-html-tags -- static JSON with < escaped -->
	{@html jsonLdTag}
</svelte:head>

{#snippet menu(deck: { id: string; name: string }, def?: DeckDefinition)}
	<DropdownMenu.Root>
		<DropdownMenu.Trigger
			class="flex size-11 shrink-0 items-center justify-center rounded-md hover:text-accent dark:hover:text-accent-dark {focus}"
			aria-label="Options for {deck.name}"
		>
			<span aria-hidden="true">⋯</span>
		</DropdownMenu.Trigger>
		<DropdownMenu.Portal>
			<DropdownMenu.Content
				align="end"
				sideOffset={4}
				class="z-50 min-w-48 rounded-md border border-line bg-paper p-1 dark:border-line-dark dark:bg-paper-dark"
			>
				{#if def}
					<DropdownMenu.Item class={menuItem} onSelect={() => (sharing = def)}>
						Share link
					</DropdownMenu.Item>
					<DropdownMenu.Item class={menuItem} onSelect={() => downloadDeckFile(def)}>
						Download deck file
					</DropdownMenu.Item>
					<DropdownMenu.Separator class="my-1 h-px bg-line dark:bg-line-dark" />
				{/if}
				<DropdownMenu.Item class={menuItem} onSelect={() => (deleting = deck)}>
					Delete
				</DropdownMenu.Item>
			</DropdownMenu.Content>
		</DropdownMenu.Portal>
	</DropdownMenu.Root>
{/snippet}

{#snippet starters(rows: { name: string; count: string; start: () => void }[])}
	<ul class={rowList}>
		{#each rows as row (row.name)}
			<li>
				<button
					type="button"
					class="{rowContent} w-full text-left disabled:cursor-not-allowed"
					disabled={!ready}
					onclick={row.start}
				>
					<span class={rowName}>{row.name}</span>
					<span class="text-sm {muted}">{row.count}</span>
				</button>
			</li>
		{/each}
	</ul>
{/snippet}

<main class="mx-auto flex max-w-[1180px] flex-col gap-11 px-4 py-10">
	<div>
		<div
			class="flex flex-wrap justify-between gap-x-6 {hasDecks
				? 'items-center gap-y-3'
				: 'items-end gap-y-5'}"
		>
			{#if hasDecks}
				<h1 id="decks-heading" class="font-heading text-3xl font-bold tracking-tight">
					Your decks
				</h1>
			{:else}
				<div>
					<h1 class="font-heading text-3xl font-bold tracking-tight">
						Memorize Scripture and catechisms
					</h1>
					<p class="mt-3 text-lg {muted}">
						Choose a deck below or make your own, then study it in
						<a class={link} href="https://apps.ankiweb.net/">Anki</a>.
					</p>
				</div>
			{/if}
			<div class="flex flex-wrap gap-2">
				<label
					class="{button} relative min-h-11 cursor-pointer has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent has-disabled:cursor-not-allowed has-disabled:opacity-50 dark:has-focus-visible:outline-accent-dark"
				>
					Open a deck file…
					<input
						type="file"
						accept=".json,application/json"
						class="sr-only"
						disabled={!ready}
						onchange={openFile}
					/>
				</label>
				<button
					type="button"
					class="{primary} min-h-11 px-4"
					disabled={!ready}
					onclick={() => goto(resolve('/deck/[id]', { id: 'new' }))}
				>
					New deck
				</button>
			</div>
			{#if fileError}
				<p
					role="alert"
					class="w-full text-sm break-words text-red-700 sm:text-right dark:text-red-400"
				>
					{fileError}
				</p>
			{/if}
		</div>

		{#if hasDecks}
			<ul aria-labelledby="decks-heading" class="{rowList} mt-4">
				{#each decks as def (def.id)}
					<li class="flex items-center gap-2 pr-1">
						<a href={resolve('/deck/[id]', { id: def.id })} class="{rowContent} min-w-0 flex-1">
							<span class={rowName}>{def.name}</span>
							<span class="text-sm {muted}">{summary(def)} · {exported(def)}</span>
						</a>
						{@render menu(def, def)}
					</li>
				{/each}
				{#each retired as deck (deck.id)}
					<li class="flex items-center gap-2 pr-1">
						<a href={resolve('/deck/[id]', { id: deck.id })} class="{rowContent} min-w-0 flex-1">
							<span class={rowName}>{deck.name}</span>
							<span class="text-sm {muted}">
								{withArticle(deck.catechism, true)} is no longer available.
							</span>
						</a>
						{@render menu(deck)}
					</li>
				{/each}
			</ul>
		{/if}
	</div>

	<div class="grid items-start gap-x-10 gap-y-8 md:grid-cols-2">
		<section aria-labelledby="passages-heading" class="min-w-0 space-y-3">
			<h2 id="passages-heading" class="font-heading text-xl font-bold">Ready-made passages</h2>
			{@render starters(passageDecks)}
			<p class="text-sm {muted}">
				The Old and New Testament verses are from
				<a class={link} href="https://billygrahamlibrary.org/decision-card/" target="_blank"
					>Billy Graham's decision card</a
				>.
			</p>
		</section>
		<section aria-labelledby="catechisms-heading" class="min-w-0 space-y-3">
			<h2 id="catechisms-heading" class="font-heading text-xl font-bold">Catechisms</h2>
			{@render starters(catechismDecks)}
		</section>
	</div>
</main>

<ConfirmDialog
	bind:open={() => deleting !== null, (open) => !open && (deleting = null)}
	title="Delete “{deleting?.name}”?"
	description="It is removed from this browser. Its cards stay in Anki."
	confirm="Delete"
	destructive
	onconfirm={() => {
		if (deleting) deleteDeck(deleting.id);
		decks = listDecks();
		retired = listRetiredDecks();
	}}
/>
{#if sharing}
	<ShareDialog
		bind:open={() => sharing !== null, (open) => !open && (sharing = null)}
		def={sharing}
	/>
{/if}
