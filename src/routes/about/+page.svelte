<script lang="ts">
	import Meta from '#lib/ui/Meta.svelte';
	import { Accordion } from 'bits-ui';
	import { CATECHISMS } from '#lib/core/catechisms.ts';
	import { ESV_COPYRIGHT_PAGE } from '#lib/core/translations.ts';
	import { focus, link, muted } from '#lib/ui/styles.ts';

	const questions: { q: string; a: string }[] = [
		{
			q: 'Why memorize with Anki?',
			a: 'The blessed man meditates on the law of the LORD "day and night" (Psalm 1:2). Anki helps with that: it is a flash card app that waits longer to show a card each time you remember it. Verses you know well come up rarely, so you can keep them while you learn new ones.'
		},
		{
			q: 'What is on a card?',
			a: 'The front shows the reference and the verse before it, and you recite the verse. A catechism card asks one question, with the proof texts under the answer. Verses and answers over about 30 words are split into two or three cards. To move a split, choose Adjust breaks.'
		},
		{
			q: 'How do I get the deck into Anki?',
			a: 'Choose Export for Anki, then open the file with Anki. In the import options, turn on “Import any deck presets”. This sets the deck to 3 new cards a day; Anki’s own default is 20. You can change the number later in the deck’s Options in Anki.'
		},
		{
			q: 'Can I change a deck I already imported?',
			a: 'Yes. Change it here, then export and import it again. Your cards in Anki keep their progress. If you rename the deck, rename it in Anki too before you import, or new cards go into a second deck. Anki does not delete the cards of passages you remove; the export window gives a search that finds them. Changing the translation makes new cards with no progress.'
		},
		{
			q: 'Are my decks saved?',
			a: 'Yes, but only in the browser that made them. Clearing this site’s data deletes them. A browser can also delete them when your device is low on space, and Safari can after a week without a visit. Cards already in Anki are not affected. Firefox may ask to store data in persistent storage. Allow it, and Firefox keeps your decks until you clear them. To back up a deck or move it to another browser, choose Share › Download deck file.'
		},
		{
			q: 'What does the site record about my visit?',
			a: 'We count visits with Umami, which sets no cookies. It records the page, the site that referred you, your browser, device, screen size, language and approximate location. It also records when you make, export or share a deck, or open a shared one, with the translation or catechism and the number of passages. Your passages, deck names and share links are not sent.'
		}
	];
</script>

<Meta
	title="About · manna.cards"
	path="/about"
	description="How manna.cards works: what is on a card, how to import and update a deck in Anki, and where the Bible translations and catechisms come from."
/>

<main class="mx-auto max-w-[1180px] space-y-10 px-4 py-10 leading-relaxed">
	<section>
		<h1 class="font-heading text-3xl font-bold tracking-tight">About</h1>
		<p class="mt-4">
			manna.cards makes <a class={link} href="https://apps.ankiweb.net/">Anki</a> flash cards from Bible
			passages and catechism questions.
		</p>
		<figure class="mt-6 border-l-2 border-accent pl-4 dark:border-accent-dark">
			<blockquote class="font-serif text-lg">
				Thy word have I hid in mine heart, that I might not sin against thee.
			</blockquote>
			<figcaption class="mt-1 text-sm {muted}">Psalm 119:11 (KJV)</figcaption>
		</figure>
	</section>

	<section aria-labelledby="questions-heading">
		<h2 id="questions-heading" class="font-heading text-xl font-bold">Questions</h2>
		<Accordion.Root
			type="multiple"
			class="mt-3 divide-y divide-line border-y border-line dark:divide-line-dark dark:border-line-dark"
		>
			{#each questions as item (item.q)}
				<Accordion.Item value={item.q}>
					<Accordion.Header level={3}>
						<Accordion.Trigger
							class="group flex min-h-12 w-full items-center justify-between gap-3 py-2 text-left font-medium {focus}"
						>
							{item.q}
							<span
								aria-hidden="true"
								class="text-muted transition-transform group-data-[state=open]:rotate-180">▾</span
							>
						</Accordion.Trigger>
					</Accordion.Header>
					<Accordion.Content class="pb-4">{item.a}</Accordion.Content>
				</Accordion.Item>
			{/each}
		</Accordion.Root>
		<p class="mt-4">
			Questions or feedback? Email
			<a class={link} href="mailto:allan@fidelistech.ca?subject=manna.cards%20feedback"
				>allan@fidelistech.ca</a
			>
		</p>
	</section>

	<section id="texts" aria-labelledby="texts-heading" class="space-y-6">
		<h2 id="texts-heading" class="font-heading text-xl font-bold">Texts and copyright</h2>
		<section>
			<h3 class="font-semibold">Bible translations</h3>
			<p class="mt-3 {muted}">
				{#if __ESV_ENABLED__}
					The BSB, WEB, KJV and LSV come from <a class={link} href="https://ebible.org/"
						>eBible.org</a
					>; the ESV is fetched from Crossway's ESV API as you build a deck, and is not stored.
				{:else}
					From <a class={link} href="https://ebible.org/">eBible.org</a>.
				{/if}
			</p>
			<dl class="mt-3 space-y-3">
				<div>
					<dt class="font-medium">Berean Standard Bible (BSB)</dt>
					<dd class={muted}>Public domain since 2023.</dd>
				</div>
				<div>
					<dt class="font-medium">World English Bible (WEB)</dt>
					<dd class={muted}>Public domain. “World English Bible” is a trademark of eBible.org.</dd>
				</div>
				<div>
					<dt class="font-medium">King James Version (KJV)</dt>
					<dd class={muted}>Public domain outside the United Kingdom.</dd>
				</div>
				<div>
					<dt class="font-medium">Literal Standard Version (LSV)</dt>
					<dd class={muted}>
						Copyright © 2020 Covenant Press, licensed under
						<a class={link} href="https://creativecommons.org/licenses/by-sa/4.0/"
							>Creative Commons Attribution-ShareAlike 4.0</a
						>. Decks that use it carry that credit and are shared under the same license. The LSV
						writes the divine name as YHWH, and brackets words it supplies.
						<a class={link} href="https://lsvbible.com">lsvbible.com</a>
					</dd>
				</div>
				{#if __ESV_ENABLED__}
					<div>
						<dt class="font-medium">English Standard Version (ESV)</dt>
						<dd class={muted}>
							{ESV_COPYRIGHT_PAGE}
							<a class={link} href="https://www.esv.org">www.esv.org</a>
						</dd>
					</div>
				{/if}
			</dl>
		</section>

		<section>
			<h3 class="font-semibold">Catechisms</h3>
			<dl class="mt-3 space-y-3">
				{#each Object.values(CATECHISMS) as catechism (catechism.id)}
					<div>
						<dt class="font-medium">{catechism.name} ({catechism.short})</dt>
						<dd class={muted}>
							{#if catechism.credit}
								{catechism.credit}
							{:else}
								Public domain, from
								<a class={link} href="https://github.com/NonlinearFruit/Creeds.json">Creeds.json</a
								>.
							{/if}
							{#if catechism.id === 'hsc'}
								The proofs for questions 5, 6, 13, 55 and 73 were added by manna.cards for answers
								that quote Scripture; the 1860 printing does not cite them.
							{/if}
							{#if catechism.id === 'wsc'}
								The proofs are the Westminster Assembly's, from the London printing of 1649, as
								transcribed by the
								<a class={link} href="https://github.com/textcreationpartnership/A80320"
									>Text Creation Partnership</a
								>.
							{/if}
						</dd>
					</div>
				{/each}
			</dl>
		</section>
	</section>

	<section aria-labelledby="code-heading">
		<h2 id="code-heading" class="font-heading text-xl font-bold">Code</h2>
		<p class="mt-3">
			The code is on <a class={link} href="https://github.com/Allan-Cao/manna.cards">GitHub</a> under
			the MIT License.
		</p>
	</section>
</main>
