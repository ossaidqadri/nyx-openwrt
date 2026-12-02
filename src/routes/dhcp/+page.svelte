<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { dhcpConfig } from '$lib/network';
	import { poll } from '$lib/poll.svelte';

	const d = poll('DHCP', dhcpConfig, 30000);
</script>

<div class="grid gap-6">
	<DataTable
		rows={d.data?.pools.map((p) => ({ ...p, ignore: p.ignore ? 'DHCP off' : 'DHCP on' }))}
		columns={[
			{ key: 'name', label: 'Pool', class: 'font-medium' },
			{ key: 'ignore', label: 'State' },
			{ key: 'start', label: 'First address' },
			{ key: 'limit', label: 'Size' },
			{ key: 'leasetime', label: 'Lease time' }
		]}
	/>
	<DataTable
		rows={d.data?.statics}
		empty="No static leases."
		columns={[
			{ key: 'name', label: 'Static lease', class: 'font-medium' },
			{ key: 'ip', label: 'IP' },
			{ key: 'mac', label: 'MAC', class: 'font-mono text-xs' }
		]}
	/>
	<KvCard title="dnsmasq" description="DNS and DHCP server options" rows={d.data?.dnsmasq} />
</div>
