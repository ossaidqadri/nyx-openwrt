<script lang="ts">
	import type { Snippet } from 'svelte';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';

	type Row = [string, string | number | undefined];
	const placeholder: Row[] = [
		['', undefined],
		['', undefined],
		['', undefined]
	];
	let {
		title,
		description,
		rows,
		badges,
		extra,
		footer
	}: { title: string; description?: string; rows?: Row[]; badges?: Snippet; extra?: Snippet; footer?: Snippet } = $props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{title}</Card.Title>
		{#if badges}<Card.Description class="flex gap-2">{@render badges()}</Card.Description>
		{:else if description}<Card.Description>{description}</Card.Description>{/if}
	</Card.Header>
	<Card.Content>
		{#each rows ?? placeholder as [label, value], i (i)}
			<div class="flex justify-between gap-4 py-1 text-sm">
				<span class="text-muted-foreground">{label}</span>
				{#if !rows}<Skeleton class="h-4 w-24" />{:else}<span class="break-all text-right">{value}</span>{/if}
			</div>
		{/each}
		{@render extra?.()}
	</Card.Content>
	{#if footer}<Card.Footer class="gap-2">{@render footer()}</Card.Footer>{/if}
</Card.Root>
