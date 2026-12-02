<script lang="ts">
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
		rows
	}: { title: string; description?: string; rows?: Row[] } =
		$props();
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{title}</Card.Title>
		{#if description}<Card.Description>{description}</Card.Description>{/if}
	</Card.Header>
	<Card.Content>
		{#each rows ?? placeholder as [label, value], i (i)}
			<div class="flex justify-between gap-4 py-1 text-sm">
				<span class="text-muted-foreground">{label}</span>
				{#if !rows}<Skeleton class="h-4 w-24" />{:else}<span class="break-all text-right">{value}</span>{/if}
			</div>
		{/each}
	</Card.Content>
</Card.Root>
