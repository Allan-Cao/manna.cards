<script lang="ts">
	import Meta from '#lib/ui/Meta.svelte';
	import { Tabs } from 'bits-ui';
	import { untrack } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { buildDeck, type BuildResult } from '#lib/core/build.ts';
	import { cleanDeckName, freeDeckName, NEW_DECK_NAME } from '#lib/core/deckdef.ts';
	import { CATECHISMS } from '#lib/core/catechisms.ts';
	import { countItems } from '#lib/core/list.ts';
	import type { Break, DeckDefinition, TranslationId } from '#lib/core/model.ts';
	import { TRANSLATIONS } from '#lib/core/translations.ts';
	import { exportDeck, loaders, type ExportReport } from './browser.ts';
	import ConfirmDialog from './ConfirmDialog.svelte';
	import ExportDialog from './ExportDialog.svelte';
	import ItemCards from './ItemCards.svelte';
	import PassagePanel from './PassagePanel.svelte';
	import ShareDialog from './ShareDialog.svelte';
	import {
		deckStored,
		loadDeck,
		loadExport,
		savedDeckNames,
		saveDeck,
		saveTranslation,
		watchDeck
	} from './storage.ts';
	import { button, field, focus, label, link, muted, notice, primary } from './styles.ts';
	import { count, message } from './text.ts';
	import TranslationSelect from './TranslationSelect.svelte';

	let { initial, isNew }: { initial: DeckDefinition; isNew: boolean } = $props();

	// The editor keeps its own copy; the page remounts it for another deck.
	const def = $state(untrack(() => structuredClone(initial)));
	/** Set for a catechism deck, whose list holds question numbers. A deck never changes kind. */
	const catechism = untrack(() => (def.catechism ? CATECHISMS[def.catechism] : null));
	let exported = $state(loadExport(def.id));
	/** The browser refused to store the deck, so it lasts only as long as this page. */
	let unsaved = $state(false);
	/** A new deck, not saved yet: that happens at its first change, so one left untouched is gone. */
	let draft = untrack(() => isNew);
	const untouched = untrack(() => $state.snapshot(initial));
	/** Gives a deck just saved its own address. The page keeps this editor, as the id is the same. */
	function endDraft() {
		draft = false;
		goto(resolve('/deck/[id]', { id: def.id }), { replace: true, reset: false });
	}
	$effect(() => {
		let snapshot = $state.snapshot(def);
		if (draft) {
			if (JSON.stringify(snapshot) === JSON.stringify(untouched)) return;
			if (def.name === untouched.name) {
				// Another tab may have saved a deck with this name since the page opened.
				def.name = freeDeckName(NEW_DECK_NAME, savedDeckNames());
				snapshot = $state.snapshot(def);
			}
			saveDeck(snapshot);
			window.umami?.track('new-deck', { source: def.translation });
			endDraft();
		}
		// Saving what is stored already would send a change taken from another tab back to it.
		if (JSON.stringify(snapshot) !== JSON.stringify(loadDeck(def.id))) saveDeck(snapshot);
		unsaved = !deckStored(def.id);
	});
	// Another tab may change or delete the deck: take its version rather than save over it.
	$effect(() =>
		watchDeck(def.id, () => {
			const stored = loadDeck(def.id);
			if (!stored) {
				if (!draft) goto(resolve('/'), { replaceState: true });
				return;
			}
			if (draft) endDraft(); // its share link was opened and added in the other tab
			Object.assign(def, stored);
			exported = loadExport(def.id);
		})
	);

	// The list is rebuilt a moment after typing stops; breaks and translation apply at once. A
	// remote translation (the ESV) waits longer, since each new passage is a request.
	let list = $state(def.list);
	$effect(() => {
		const text = def.list;
		const wait = TRANSLATIONS[def.translation].remote ? 800 : 300;
		const timer = setTimeout(() => (list = text), wait);
		return () => clearTimeout(timer);
	});

	let built = $state.raw<BuildResult & { open: Set<string> }>();
	let buildError = $state('');
	let labels: string[] = []; // of the previous build
	$effect(() => {
		// Only what changes the cards: renaming the deck does not rebuild them.
		const breaks = $state.snapshot(def.breaks);
		const d = { ...untouched, translation: def.translation, list, breaks };
		let current = true;
		buildDeck(
			d,
			loaders(() => current),
			0
		).then(
			(result) => {
				if (!current) return;
				const next = result.groups.flatMap((g) => g.items).map((section) => section.label);
				// The first three passages start open, and so does one added on its own.
				const added = next.filter((label) => !labels.includes(label));
				const open = new Set([...next.slice(0, 3), ...(added.length === 1 ? added : [])]);
				labels = next;
				[built, buildError] = [{ ...result, open }, ''];
			},
			(e) => current && (buildError = message(e))
		);
		return () => (current = false);
	});

	/** One flat list, so a passage's panel stays when a heading added above moves it to another group. */
	const rows = $derived(
		(built?.groups ?? []).flatMap(({ heading, items }) =>
			items.map((section, i) => ({ section, heading: i === 0 && heading, level: heading ? 4 : 3 }))
		)
	);
	const items = $derived(rows.flatMap((row) => row.section.items).filter((item) => !item.skipped));
	const summary = $derived([
		count(rows.length, catechism ? 'question' : 'passage'),
		...(catechism ? [] : [count(items.length, 'verse')]),
		count(built?.build.notes.length ?? 0, 'card')
	]);
	const stale = $derived(items.filter((item) => item.stale).map((item) => item.label));
	const translation = $derived(TRANSLATIONS[def.translation]);
	/** A stored deck in a translation this site does not offer (the ESV off the preview site). */
	const unavailable = $derived(!catechism && !!translation.remote && !__ESV_ENABLED__);
	const blocked = $derived(
		unavailable
			? `The ${translation.short} is not available on this site.`
			: !built
				? 'Making cards…'
				: built.errors.length
					? 'Fix the marked lines to export.'
					: built.limitErrors.length
						? 'Shorten the list to export.'
						: built.build.notes.length === 0
							? `Add a ${catechism ? 'question' : 'passage'} to export.`
							: ''
	);
	const renamed = $derived(exported && cleanDeckName(def.name) !== exported.name);

	function setBreaks(key: string, breaks: Break[] | undefined) {
		if (breaks) def.breaks[key] = breaks;
		else delete def.breaks[key];
	}

	let askTranslation = $state<TranslationId | null>(null);
	function setTranslation(t: TranslationId) {
		def.translation = t;
		def.breaks = {}; // word positions belong to the old text
		saveTranslation(t); // the next new deck starts in it
	}

	let exportOpen = $state(false);
	let report = $state<ExportReport | null>(null);
	let exportError = $state<string | null>(null);
	/** One export at a time: each needs its own revision and compares with the one before. */
	let exporting = $state(false);
	async function runExport() {
		if (exporting) return;
		exporting = true;
		[report, exportError, exportOpen] = [null, null, true];
		// Another tab may have exported since this one loaded the deck.
		const revision = (def.revision = Math.max(def.revision, loadDeck(def.id)?.revision ?? 0) + 1);
		saveDeck($state.snapshot(def));
		try {
			report = await exportDeck($state.snapshot(def));
			exported = loadExport(def.id);
			window.umami?.track('export-apkg', {
				source: def.catechism ?? def.translation,
				passages: countItems(def)
			});
		} catch (e) {
			if (def.revision === revision) def.revision -= 1;
			exportError = message(e);
		} finally {
			exporting = false;
		}
	}

	let shareOpen = $state(false);

	/** Wide screens show the list and the cards side by side; narrow ones put them in tabs. */
	const wide = new MediaQuery('min-width: 64rem');
	/** A deck that already has a list opens on its cards. */
	let tab = $state(untrack(() => (def.list.trim() ? 'cards' : 'list')));
	const tabTrigger = `min-h-12 border-b-2 border-transparent -mb-px text-sm font-medium data-[state=active]:border-current ${focus}`;
</script>

<Meta title="{cleanDeckName(def.name)} · manna.cards" noindex />

{#snippet actions()}
	<button type="button" class="{button} min-h-11" onclick={() => (shareOpen = true)}>Share</button>
	<button
		type="button"
		class="{primary} min-h-11"
		disabled={!!blocked || exporting}
		aria-describedby="export-blocked"
		onclick={runExport}
	>
		Export for Anki
	</button>
{/snippet}

{#snippet listPanel()}
	<section aria-label="Deck" class="space-y-5 {wide.current ? 'sticky top-4 self-start' : ''}">
		<div>
			<label for="deck-name" class={label}>Name</label>
			<input id="deck-name" class="{field} mt-1" bind:value={def.name} autocomplete="off" />
			{#if renamed && exported}
				<p class="{notice} mt-2">
					In Anki this deck is still “{exported.name}”. Rename it there to “{cleanDeckName(
						def.name
					)}” before you import, or the new cards go into a second deck.
				</p>
			{/if}
		</div>
		{#if catechism}
			<p class="text-sm {muted}">{catechism.name}</p>
		{:else}
			<div>
				<label for="deck-translation" class={label}>Translation</label>
				<div class="mt-1">
					<TranslationSelect
						id="deck-translation"
						bind:value={
							() => def.translation,
							(t) => {
								if (t === def.translation) return;
								if (exported) askTranslation = t;
								else setTranslation(t);
							}
						}
					/>
				</div>
			</div>
		{/if}
		<div>
			<label for="deck-list" class={label}>{catechism ? 'Questions' : 'Passages'}</label>
			<p id="list-help" class="mt-1 text-sm {muted}">
				{#if catechism}
					One per line: a number (<code>5</code>) or a range (<code>1-10</code>), from 1 to
					{catechism.count}. Start a line with <code>#</code> for a heading.
				{:else}
					One per line: <code>Psalm 23</code>, <code>John 3:16-18</code>,
					<code>John 14:1-3, 6</code>. Start a line with <code>#</code> for a heading.
				{/if}
			</p>
			<textarea
				id="deck-list"
				class="{field} mt-2 min-h-64 resize-y leading-relaxed"
				rows="12"
				spellcheck="false"
				aria-describedby="list-help list-errors"
				aria-invalid={!!built?.errors.length}
				bind:value={def.list}></textarea>
			<ul id="list-errors" aria-live="polite" class="mt-2 space-y-1 text-sm">
				{#each built?.errors ?? [] as error (error.line)}
					<li class="text-red-700 dark:text-red-400">
						<span class="font-semibold">Line {error.line}:</span>
						{error.message}
					</li>
				{/each}
			</ul>
		</div>
	</section>
{/snippet}

{#snippet cardsPanel()}
	<section aria-labelledby="cards-heading" class="min-w-0">
		<div class="flex flex-wrap items-baseline justify-between gap-x-4">
			<h2 id="cards-heading" class="font-heading text-xl font-bold">Cards</h2>
			{#if built}
				<p class="text-sm {muted}" aria-live="polite">{summary.join(' · ')}</p>
			{/if}
		</div>
		{#if unavailable}
			<p role="alert" class="{notice} mt-3">Choose another translation to see this deck's cards.</p>
		{:else if buildError}
			<p role="alert" class="mt-3 text-red-700 dark:text-red-400">{buildError}</p>
		{/if}
		{#if built?.limitErrors.length}
			<ul role="alert" class="mt-3 space-y-1 text-red-700 dark:text-red-400">
				{#each built.limitErrors as error (error)}
					<li>{error}</li>
				{/each}
			</ul>
		{/if}
		{#if !catechism && !unavailable && translation.copyright}
			{@const site = translation.link?.replace('https://', '')}
			<p class="mt-3 text-sm {muted}">
				{translation.copyright}
				<a class={link} href="https://{site}">{site}</a>
			</p>
		{/if}
		{#if stale.length}
			<p class="{notice} mt-3">
				The text of {stale.join(', ')} has changed. Your breaks there were replaced with automatic ones.
			</p>
		{/if}
		{#if built && rows.length === 0}
			<p class="mt-3 {muted}">No cards yet.</p>
		{/if}
		<div class="mt-4 {catechism ? 'space-y-3' : ''}">
			{#each rows as { section, heading, level } (section.label)}
				{#if heading}
					<h3
						class="mb-2 border-b border-line pb-1 font-heading text-lg font-bold not-first:mt-6 dark:border-line-dark"
					>
						{heading}
					</h3>
				{/if}
				{#if catechism}
					<ItemCards item={section.items[0]} onbreaks={setBreaks} />
				{:else}
					<PassagePanel
						passage={section}
						startOpen={!!built?.open.has(section.label)}
						{level}
						translation={translation.short}
						onbreaks={setBreaks}
					/>
				{/if}
			{/each}
		</div>
	</section>
{/snippet}

<main class="mx-auto max-w-[1180px] px-4 pt-8 {wide.current ? 'pb-8' : 'pb-4'}">
	<div class="flex flex-wrap items-start justify-between gap-4">
		<h1 class="min-w-0 font-heading text-2xl font-bold tracking-tight break-words sm:text-3xl">
			{cleanDeckName(def.name)}
		</h1>
		{#if wide.current}
			<div class="flex flex-col items-end gap-1">
				<div class="flex gap-2">{@render actions()}</div>
				<p id="export-blocked" class="text-right text-sm {muted}">{blocked}</p>
			</div>
		{/if}
	</div>

	{#if unsaved}
		<p class="{notice} mt-4">
			This browser is not saving this deck. It is lost when you close or reload the page. To keep
			it, choose Share › Download deck file.
		</p>
	{/if}

	{#if wide.current}
		<div class="mt-6 grid grid-cols-[minmax(0,24rem)_minmax(0,1fr)] gap-10">
			{@render listPanel()}
			{@render cardsPanel()}
		</div>
	{:else}
		<Tabs.Root bind:value={tab} class="mt-4">
			<Tabs.List class="grid grid-cols-2 border-b border-line dark:border-line-dark">
				<Tabs.Trigger value="list" class={tabTrigger}
					>{catechism ? 'Questions' : 'Passages'}</Tabs.Trigger
				>
				<Tabs.Trigger value="cards" class={tabTrigger}>Cards</Tabs.Trigger>
			</Tabs.List>
			<Tabs.Content value="list" class="pt-5">{@render listPanel()}</Tabs.Content>
			<Tabs.Content value="cards" class="pt-5">{@render cardsPanel()}</Tabs.Content>
		</Tabs.Root>
	{/if}
</main>

{#if !wide.current}
	<div
		class="sticky bottom-0 z-10 border-t border-line bg-paper px-4 py-3 dark:border-line-dark dark:bg-paper-dark"
	>
		{#if blocked}<p id="export-blocked" class="mb-2 text-sm {muted}">{blocked}</p>{/if}
		<div class="grid grid-cols-[1fr_2fr] gap-2">{@render actions()}</div>
	</div>
{/if}

<ConfirmDialog
	bind:open={() => askTranslation !== null, (open) => !open && (askTranslation = null)}
	title="Change to the {askTranslation ? TRANSLATIONS[askTranslation].short : ''}?"
	description="Your next export makes new cards in the {askTranslation
		? TRANSLATIONS[askTranslation].short
		: ''}, with no progress. The old cards stay in Anki until you delete them. Breaks you set are cleared."
	confirm="Change translation"
	onconfirm={() => askTranslation && setTranslation(askTranslation)}
/>
<ExportDialog bind:open={exportOpen} {report} error={exportError} />
<ShareDialog bind:open={shareOpen} {def} />
