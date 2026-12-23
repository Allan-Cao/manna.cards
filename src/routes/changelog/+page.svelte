<script lang="ts">
	import Meta from '#lib/ui/Meta.svelte';
	import { changelog, planned } from '#lib/changelog.ts';
</script>

<Meta
	title="Changelog · manna.cards"
	path="/changelog"
	description="What is new on manna.cards, and what is planned."
/>

<main class="mx-auto max-w-[1180px] space-y-10 px-4 py-10 leading-relaxed">
	<h1 class="font-heading text-3xl font-bold tracking-tight">Changelog</h1>

	{#if planned.length}
		<section aria-labelledby="planned-heading">
			<h2 id="planned-heading" class="font-heading text-xl font-bold">Planned</h2>
			<ul class="mt-3 list-disc space-y-1 pl-5">
				{#each planned as item (item)}
					<li>{item}</li>
				{/each}
			</ul>
		</section>
	{/if}

	<section aria-labelledby="changes-heading" class="space-y-5">
		<h2 id="changes-heading" class="font-heading text-xl font-bold">Changes</h2>
		{#each changelog as day (day.date)}
			<div>
				<h3 class="font-semibold"><time datetime={day.date}>{day.date}</time></h3>
				<ul class="mt-1 list-disc space-y-1 pl-5">
					{#each day.notes as note (note)}
						<li>{note}</li>
					{/each}
				</ul>
			</div>
		{/each}
	</section>
</main>
