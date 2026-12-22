<script lang="ts">
	import Meta from '#lib/ui/Meta.svelte';
	import { page } from '$app/state';
	import { resolve } from '$app/paths';
	import DeckEditor from '#lib/ui/DeckEditor.svelte';
	import { withArticle } from '#lib/core/catechisms.ts';
	import { freeDeckName, NEW_DECK_NAME, newDeck } from '#lib/core/deckdef.ts';
	import { loadDeck, loadRetiredDeck, loadTranslation, savedDeckNames } from '#lib/ui/storage.ts';
	import { link, muted } from '#lib/ui/styles.ts';

	/** `/deck/new` is an empty deck, which the editor saves under its own id at the first change. */
	const isNew = $derived(page.params.id === 'new');
	const def = $derived(
		isNew
			? newDeck(freeDeckName(NEW_DECK_NAME, savedDeckNames()), loadTranslation())
			: loadDeck(page.params.id ?? '')
	);
	const retired = $derived(def ? null : loadRetiredDeck(page.params.id ?? ''));
</script>

<!-- The editor sets the title from the deck name as it is edited. -->
{#if retired}<Meta title="{retired.name} · manna.cards" noindex />
{:else if !def}<Meta title="Deck not found · manna.cards" noindex />{/if}

{#if def}
	{#key def.id}
		<DeckEditor initial={def} {isNew} />
	{/key}
{:else if retired}
	<main class="mx-auto max-w-[1180px] px-4 py-10">
		<h1 class="font-heading text-2xl font-bold break-words">{retired.name}</h1>
		<p role="alert" class="mt-3">
			{withArticle(retired.catechism, true)} is no longer available, so this deck cannot be built. Its
			cards stay in Anki.
		</p>
		<p class="mt-3"><a class={link} href={resolve('/')}>Back to your decks</a></p>
	</main>
{:else}
	<main class="mx-auto max-w-[1180px] px-4 py-10">
		<h1 class="font-heading text-2xl font-bold">Deck not found</h1>
		<p class="mt-3 {muted}">
			Decks are saved only in the browser that made them. To move one, open it there and choose
			Share.
		</p>
		<p class="mt-3"><a class={link} href={resolve('/')}>Back to your decks</a></p>
	</main>
{/if}
