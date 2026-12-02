<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { firewall } from '$lib/network';
	import { poll } from '$lib/poll.svelte';

	const fw = poll('Firewall', firewall, 30000);
</script>

<div class="grid gap-6">
	<KvCard
		title="Defaults"
		rows={fw.data && Object.entries(fw.data.defaults).map(([k, v]): [string, string] => [k, v])}
	/>
	<DataTable
		rows={fw.data?.zones.map((z) => ({ ...z, masq: z.masq ? 'yes' : '' }))}
		columns={[
			{ key: 'name', label: 'Zone', class: 'font-medium' },
			{ key: 'networks', label: 'Networks' },
			{ key: 'input', label: 'Input' },
			{ key: 'output', label: 'Output' },
			{ key: 'forward', label: 'Forward' },
			{ key: 'masq', label: 'NAT' }
		]}
	/>
	<DataTable
		rows={fw.data?.forwardings}
		empty="No forwardings."
		columns={[
			{ key: 'src', label: 'Forward from' },
			{ key: 'dest', label: 'to' }
		]}
	/>
	<DataTable
		rows={fw.data?.rules}
		empty="No rules."
		columns={[
			{ key: 'name', label: 'Rule', class: 'font-medium' },
			{ key: 'src', label: 'From' },
			{ key: 'dest', label: 'To' },
			{ key: 'proto', label: 'Protocol' },
			{ key: 'port', label: 'Port' },
			{ key: 'target', label: 'Action' }
		]}
	/>
	<DataTable
		rows={fw.data?.redirects}
		empty="No port forwards."
		columns={[
			{ key: 'name', label: 'Port forward', class: 'font-medium' },
			{ key: 'src', label: 'Zone' },
			{ key: 'port', label: 'External port' },
			{ key: 'to', label: 'Internal address' }
		]}
	/>
</div>
