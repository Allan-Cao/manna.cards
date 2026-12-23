<script lang="ts">
	let {
		title,
		description,
		path,
		noindex = false
	}: {
		title: string;
		description?: string;
		path?: string;
		noindex?: boolean;
	} = $props();

	const url = $derived(path === undefined ? undefined : `https://manna.cards${path}`);
</script>

<svelte:head>
	<title>{title}</title>
	{#if url}<link rel="canonical" href={url} />{/if}
	<meta property="og:site_name" content="manna.cards" />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	{#if url}<meta property="og:url" content={url} />{/if}
	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
	{/if}
	<meta name="twitter:card" content="summary" />
	{#if noindex}<meta name="robots" content="noindex" />{/if}
</svelte:head>
