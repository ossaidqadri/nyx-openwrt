<script lang="ts">
	import { services } from '$lib/api';
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { poll } from '$lib/poll.svelte';

	const list = poll('Services', services, 15000);
</script>

<DataTable
	rows={list.data?.map((s) => ({
		order: s.start ?? '',
		name: s.name,
		state: s.running === null ? 'n/a' : s.running ? 'Running' : 'Stopped',
		boot: s.enabled ? 'Enabled' : 'Disabled'
	}))}
	columns={[
		{ key: 'order', label: 'Start order' },
		{ key: 'name', label: 'Service', class: 'font-medium' },
		{ key: 'boot', label: 'At boot' },
		{ key: 'state', label: 'State' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'state'}
			<Badge variant={row.state === 'Running' ? 'default' : row.state === 'n/a' ? 'outline' : 'destructive'}>{row.state}</Badge>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>
