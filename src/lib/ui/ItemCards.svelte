<script lang="ts">
	import { Toggle } from 'bits-ui';
	import type { Item } from '#lib/core/cards.ts';
	import type { Break } from '#lib/core/model.ts';
	import { verseWords } from '#lib/core/units.ts';
	import BreakEditor from './BreakEditor.svelte';
	import CardPreview from './CardPreview.svelte';
	import { quiet } from './styles.ts';

	let {
		item,
		onbreaks
	}: {
		item: Item;
		/** `undefined` returns the item to automatic breaks. */
		onbreaks: (key: string, breaks: Break[] | undefined) => void;
	} = $props();

	let editing = $state(false);
</script>

{#if editing}
	<BreakEditor
		{item}
		onchange={(breaks) => onbreaks(item.key, breaks)}
		ondone={() => (editing = false)}
	/>
{/if}
{#each item.cards as card, i (i)}
	<CardPreview {card} proofs={item.proofs}>
		{#snippet actions()}
			{#if i === 0 && verseWords(item.lines).length > 1}
				<Toggle.Root class={quiet} bind:pressed={editing}>Adjust breaks</Toggle.Root>
			{/if}
		{/snippet}
	</CardPreview>
{/each}
