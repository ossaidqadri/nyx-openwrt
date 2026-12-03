<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Input } from '$lib/components/ui/input';
	import { poll } from '$lib/poll.svelte';
	import { kernelLog } from '$lib/status';

	const log = poll('Kernel log', () => kernelLog(), 60000);
	let q = $state('');
	const rows = $derived(
		log.data
			?.filter((l) => l.msg.toLowerCase().includes(q.toLowerCase()))
			.map((l) => ({ ...l, when: `${l.time.toFixed(1)} s` }))
	);
	const bad = new Set(['emerg', 'alert', 'crit', 'err']);
</script>

<Input placeholder="Filter messages" bind:value={q} class="mb-4 max-w-sm" />
<DataTable
	{rows}
	empty="No matching kernel messages."
	columns={[
		{ key: 'when', label: 'Seconds since boot' },
		{ key: 'level', label: 'Level' },
		{ key: 'msg', label: 'Message', class: 'font-mono text-xs' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'level'}
			<Badge variant={bad.has(row.level) ? 'destructive' : row.level === 'warning' ? 'secondary' : 'outline'}>{row.level}</Badge>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>
