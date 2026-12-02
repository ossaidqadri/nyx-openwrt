<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { routes } from '$lib/network';
	import { poll } from '$lib/poll.svelte';

	const r = poll('Routing', routes, 10000);
</script>

<DataTable
	rows={r.data}
	columns={[
		{ key: 'iface', label: 'Interface' },
		{ key: 'target', label: 'Network', class: 'font-mono text-xs' },
		{ key: 'via', label: 'Gateway', class: 'font-mono text-xs' },
		{ key: 'source', label: 'Source', class: 'font-mono text-xs' }
	]}
/>
