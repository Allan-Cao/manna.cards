<script lang="ts">
	import { SITE_NAME, SITE_ORIGIN } from '#lib/ui/site.ts';

	let {
		title,
		description,
		path,
		noindex = false,
		image
	}: {
		title: string;
		description?: string;
		path?: string;
		noindex?: boolean;
		image?: string;
	} = $props();

	const url = $derived(path === undefined ? undefined : SITE_ORIGIN + path);
</script>

<svelte:head>
	<title>{title}</title>
	{#if url}<link rel="canonical" href={url} />{/if}
	<meta property="og:site_name" content={SITE_NAME} />
	<meta property="og:type" content="website" />
	<meta property="og:title" content={title} />
	{#if url}<meta property="og:url" content={url} />{/if}
	{#if description}
		<meta name="description" content={description} />
		<meta property="og:description" content={description} />
		<meta name="twitter:description" content={description} />
	{/if}
	{#if image}
		<meta property="og:image" content={image} />
		<meta name="twitter:card" content="summary_large_image" />
	{:else}
		<meta name="twitter:card" content="summary" />
	{/if}
	{#if noindex}<meta name="robots" content="noindex" />{/if}
</svelte:head>
