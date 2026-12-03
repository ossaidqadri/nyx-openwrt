<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { devices } from '$lib/api';
	import { bytes } from '$lib/format';
	import { ownAddresses } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { bandwidth } from '$lib/system';

	const b = poll(
		'Bandwidth',
		async () => {
			const [v, names, own] = await Promise.all([bandwidth(), devices().catch(() => []), ownAddresses()]);
			const byMac = new Map(names.map((d) => [d.mac, d.name]));
			return {
				v: v?.map((u) => ({
					...u,
					who: own.has(u.ip) ? 'This router' : byMac.get(u.mac.toLowerCase()) || 'Unknown device'
				}))
			};
		},
		30000
	);
</script>

{#if b.data && !b.data.v}
	<p class="text-sm text-muted-foreground">
		n/a: per-device usage needs the read-only permission file (nyx.json) installed on the router.
	</p>
{:else}
	<DataTable
		rows={b.data?.v?.map((u) => ({ ...u, rx: bytes(u.rx), tx: bytes(u.tx) }))}
		columns={[
			{ key: 'who', label: 'Device', class: 'font-medium' },
			{ key: 'ip', label: 'IP address' },
			{ key: 'mac', label: 'MAC', class: 'font-mono text-xs' },
			{ key: 'rx', label: 'Downloaded', class: 'text-right' },
			{ key: 'tx', label: 'Uploaded', class: 'text-right' }
		]}
	/>
{/if}
