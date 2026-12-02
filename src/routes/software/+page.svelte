<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { Input } from '$lib/components/ui/input';
	import { poll } from '$lib/poll.svelte';
	import { packages } from '$lib/system';

	const pk = poll('Software', packages, 300000);
	let q = $state('');
	const rows = $derived(pk.data?.filter((p) => p.name.includes(q.toLowerCase())));
</script>

<p class="mb-4 text-sm text-muted-foreground">{pk.data ? `${pk.data.length} packages installed` : ''}</p>
<Input placeholder="Filter packages" bind:value={q} class="mb-4 max-w-sm" />
<DataTable
	{rows}
	columns={[
		{ key: 'name', label: 'Package', class: 'font-medium' },
		{ key: 'version', label: 'Version', class: 'font-mono text-xs' }
	]}
/>
