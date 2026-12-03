<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { routes } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { tag } from '$lib/raw.svelte';

	const r = poll('Routing', routes, 10000);
</script>

<DataTable
	rows={r.data?.map((x) => ({
		...x,
		target: ['0.0.0.0/0', '::/0'].includes(x.target) ? tag('Default route (internet)', x.target) : x.target,
		via: x.via === 'connected' ? 'Directly connected' : x.via
	}))}
	columns={[
		{ key: 'iface', label: 'Interface' },
		{ key: 'target', label: 'Destination', class: 'font-mono text-xs' },
		{ key: 'via', label: 'Via', class: 'font-mono text-xs' },
		{ key: 'source', label: 'Source address', class: 'font-mono text-xs' }
	]}
/>
