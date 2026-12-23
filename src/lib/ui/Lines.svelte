<script lang="ts">
	import type { Text } from '#lib/core/cards.ts';

	let { lines, verseNumber }: Text = $props();

	const indent = ['pl-0', 'pl-6', 'pl-12', 'pl-18'];
</script>

{#each lines as line, i (i)}
	<div
		class={[
			indent[line.indent],
			line.paragraph && i > 0 && 'mt-3',
			(line.selah || line.title) && 'text-sm leading-relaxed text-muted italic dark:text-muted-dark'
		]}
	>
		{#if i === 0 && verseNumber !== undefined}
			<sup class="mr-0.5 font-sans text-[0.65em] font-semibold text-muted dark:text-muted-dark"
				>{verseNumber}</sup
			>{/if}{line.text}
	</div>
{/each}
