<script lang="ts" generics="T extends object">
	import type { Snippet } from 'svelte';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import * as Table from '$lib/components/ui/table';

	type Col = { key: string; label: string; class?: string };
	let {
		columns,
		rows,
		empty = 'Nothing to show.',
		cell
	}: { columns: Col[]; rows?: T[]; empty?: string; cell?: Snippet<[T, string]> } = $props();
	const get = (row: T, key: string) => String((row as Record<string, unknown>)[key] ?? '');
</script>

<div class="overflow-x-auto">
	<Table.Root>
		<Table.Header>
			<Table.Row>
				{#each columns as c (c.key)}<Table.Head class={c.class}>{c.label}</Table.Head>{/each}
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#if !rows}
				{#each [0, 1, 2] as i (i)}
					<Table.Row><Table.Cell colspan={columns.length}><Skeleton class="h-5 w-full" /></Table.Cell></Table.Row>
				{/each}
			{:else if rows.length === 0}
				<Table.Row><Table.Cell colspan={columns.length} class="text-muted-foreground">{empty}</Table.Cell></Table.Row>
			{:else}
				{#each rows as row, i (i)}
					<Table.Row>
						{#each columns as c (c.key)}
							<Table.Cell class={c.class}>
								{#if cell}{@render cell(row, c.key)}{:else}{get(row, c.key)}{/if}
							</Table.Cell>
						{/each}
					</Table.Row>
				{/each}
			{/if}
		</Table.Body>
	</Table.Root>
</div>
