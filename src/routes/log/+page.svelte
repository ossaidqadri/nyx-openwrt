<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Input } from '$lib/components/ui/input';
	import { poll } from '$lib/poll.svelte';
	import { systemLog } from '$lib/status';

	const log = poll('System log', () => systemLog(300), 5000);
	let q = $state('');
	const rows = $derived(
		log.data
			?.filter((l) => l.msg.toLowerCase().includes(q.toLowerCase()))
			.map((l) => ({ ...l, when: new Date(l.time).toLocaleTimeString() }))
	);
	const bad = new Set(['emerg', 'alert', 'crit', 'err']);
</script>

<Input placeholder="Filter messages" bind:value={q} class="mb-4 max-w-sm" />
<DataTable
	{rows}
	empty="No matching log lines."
	columns={[
		{ key: 'when', label: 'Time' },
		{ key: 'level', label: 'Level' },
		{ key: 'facility', label: 'Source' },
		{ key: 'msg', label: 'Message', class: 'font-mono text-xs' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'level'}
			<Badge variant={bad.has(row.level) ? 'destructive' : row.level === 'warning' ? 'secondary' : 'outline'}>{row.level}</Badge>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>
