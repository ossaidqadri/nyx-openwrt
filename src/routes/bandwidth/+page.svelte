<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { bytes } from '$lib/format';
	import { poll } from '$lib/poll.svelte';
	import { bandwidth } from '$lib/system';

	const b = poll('Bandwidth', async () => ({ v: await bandwidth() }), 30000);
</script>

{#if b.data && !b.data.v}
	<p class="text-sm text-muted-foreground">
		n/a: per-device usage needs the read-only permission file (nyx.json) installed on the router.
	</p>
{:else}
	<DataTable
		rows={b.data?.v?.map((u) => ({ ...u, rx: bytes(u.rx), tx: bytes(u.tx) }))}
		columns={[
			{ key: 'ip', label: 'Device' },
			{ key: 'mac', label: 'MAC', class: 'font-mono text-xs' },
			{ key: 'rx', label: 'Downloaded', class: 'text-right' },
			{ key: 'tx', label: 'Uploaded', class: 'text-right' }
		]}
	/>
{/if}
