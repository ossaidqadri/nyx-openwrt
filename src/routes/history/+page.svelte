<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { inverse, noUndoReason } from '$lib/history';
	import { loadHistory } from '$lib/history-store';
	import { CONFIG_LABEL, describe, stageUndo } from '$lib/history-ui';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { tag } from '$lib/raw.svelte';

	const log = poll('Change history', loadHistory, SETTINGS_MS);
	const rows = $derived(
		log.data?.map((e, i) => ({
			id: String(i),
			when: new Date(e.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }),
			area: tag(CONFIG_LABEL[e.config] ?? e.config, e.config),
			what: describe(e),
			entry: e
		}))
	);
</script>

<p class="mb-4 max-w-3xl text-sm text-muted-foreground">
	The last 50 changes that were applied and confirmed from Nyx. Undo stages the old value; nothing
	changes until you press Apply. Passwords are not kept, so those changes cannot be undone here.
</p>
<DataTable
	{rows}
	empty="No changes yet. Changes made after this page was installed appear here."
	columns={[
		{ key: 'when', label: 'When', class: 'whitespace-nowrap' },
		{ key: 'area', label: 'Area' },
		{ key: 'what', label: 'Change', class: 'font-mono text-xs' },
		{ key: 'id', label: '' }
	]}
>
	{#snippet cell(row, key)}
		{@const undo = inverse(row.entry)}
		{#if key === 'id'}
			{#if undo}
				<Button variant="ghost" size="sm" onclick={() => stageUndo(undo)}>Undo</Button>
			{:else}
				<Badge variant="outline" title={noUndoReason(row.entry)}>No undo</Badge>
			{/if}
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>
