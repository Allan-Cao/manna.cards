<script lang="ts">
	import { Collapsible } from 'bits-ui';
	import { untrack } from 'svelte';
	import type { Section } from '#lib/core/cards.ts';
	import type { Break } from '#lib/core/model.ts';
	import ItemCards from './ItemCards.svelte';
	import { focus, muted } from './styles.ts';
	import { count } from './text.ts';

	let {
		passage,
		startOpen,
		level,
		translation,
		onbreaks
	}: {
		passage: Section;
		/** Open at first. After that the panel keeps its own state, whatever is added around it. */
		startOpen: boolean;
		/** Heading level of the passage's name: 4 under a list heading, 3 without one. */
		level: number;
		/** Short name, for omitted verses. */
		translation: string;
		onbreaks: (key: string, breaks: Break[] | undefined) => void;
	} = $props();

	let open = $state(untrack(() => startOpen));
</script>

<Collapsible.Root bind:open>
	<svelte:element this={`h${level}`}>
		<Collapsible.Trigger
			class="group flex w-full items-baseline justify-between gap-3 rounded-md px-2 py-2 text-left hover:text-accent dark:hover:text-accent-dark {focus}"
		>
			<span class="flex items-baseline gap-2 font-medium">
				<span
					aria-hidden="true"
					class="inline-block w-3 text-muted transition-transform group-data-[state=open]:rotate-90"
					>▸</span
				>
				{passage.label}
			</span>
			<span class="shrink-0 text-sm {muted}">
				{count(passage.items.flatMap((item) => item.cards).length, 'card')}
			</span>
		</Collapsible.Trigger>
	</svelte:element>
	<Collapsible.Content class="space-y-3 pt-2 pb-4 sm:pl-5">
		{#each passage.items as item (item.key)}
			{#if item.skipped}
				<p class="text-sm {muted}">
					{item.label}
					{item.skipped === 'omitted'
						? `is not in the ${translation}, so it has no card.`
						: 'is already asked earlier in the deck.'}
				</p>
			{:else}
				<ItemCards {item} {onbreaks} />
			{/if}
		{/each}
	</Collapsible.Content>
</Collapsible.Root>
