<script lang="ts">
	import { Toggle } from 'bits-ui';
	import type { Snippet } from 'svelte';
	import type { Card } from '#lib/core/cards.ts';
	import { hintLines } from '#lib/core/render.ts';
	import Lines from './Lines.svelte';
	import { muted, quiet } from './styles.ts';

	let { card, proofs, actions }: { card: Card; proofs?: string[]; actions?: Snippet } = $props();
	let hint = $state(false);
</script>

<article
	class="rounded-lg border border-line bg-paper px-4 py-3 dark:border-line-dark dark:bg-paper-dark"
>
	<div class="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
		<p class="text-sm font-semibold">{card.reference}</p>
		<div class="flex gap-1">
			<Toggle.Root bind:pressed={hint} class={quiet}>Hint</Toggle.Root>
			{@render actions?.()}
		</div>
	</div>
	{#if card.lead}
		<div class="mt-2 font-serif leading-relaxed {muted}">
			<Lines {...card.lead} />
		</div>
	{/if}
	<div
		class={[
			'font-serif text-lg leading-relaxed',
			card.lead ? 'mt-3 border-t border-dashed border-line pt-3 dark:border-line-dark' : 'mt-2'
		]}
	>
		{#if hint}
			<span class="sr-only">First letters:</span>
			<Lines lines={hintLines(card.lines)} />
		{:else}
			<Lines lines={card.lines} verseNumber={card.verseNumber} />
		{/if}
	</div>
	{#if proofs?.length}
		<p class="mt-2 text-sm {muted}">{proofs.join('; ')}</p>
	{/if}
</article>
