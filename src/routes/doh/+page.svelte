<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { doh } from '$lib/network';
	import { poll } from '$lib/poll.svelte';

	const d = poll('HTTPS DNS proxy', doh, 15000);
</script>

<div class="grid gap-6">
	<KvCard
		title="HTTPS DNS proxy"
		rows={d.data && [
			['Status', d.data.running === null ? 'n/a' : d.data.running ? 'Running' : 'Stopped'],
			['Version', d.data.version],
			['Redirect plain DNS to the proxy', d.data.forceDns ? 'yes' : 'no']
		]}
	/>
	<DataTable
		rows={d.data?.instances}
		columns={[
			{ key: 'resolver', label: 'Resolver', class: 'font-mono text-xs' },
			{ key: 'port', label: 'Local port' },
			{ key: 'bootstrap', label: 'Bootstrap DNS' }
		]}
	/>
</div>
