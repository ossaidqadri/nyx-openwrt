<script lang="ts">
	import { board, sysInfo, uplink, zerotier } from '$lib/api';
	import EventsCard from '$lib/components/events-card.svelte';
	import HealthCard from '$lib/components/health-card.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import WanNotice from '$lib/components/wan-notice.svelte';
	import { duration, kb, mb } from '$lib/format';
	import { netWithDevice } from '$lib/names.svelte';
	import { poll } from '$lib/poll.svelte';
	import { routerStatus } from '$lib/ubus.svelte';

	const info = poll('System info', sysInfo);
	const brd = poll('Board', board, 60000);
	const up = poll(
		'Uplink',
		async () => {
			const [v, status] = await Promise.all([uplink(), routerStatus()]);
			return { v, status };
		},
		15000,
		['net']
	);
	const zt = poll('ZeroTier', async () => ({ v: await zerotier() }), 60000);

	const memPct = $derived(
		info.data
			? Math.round(((info.data.memory.total - info.data.memory.available) / info.data.memory.total) * 100)
			: 0
	);
	const flashPct = $derived(info.data ? Math.round((info.data.root.used / info.data.root.total) * 100) : 0);
</script>

<WanNotice />
<HealthCard />
<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
	{#if up.data && !up.data.v}
		<KvCard title="Internet" description="Connection to the internet" rows={[['Status', 'Down']]} />
	{:else}
		<KvCard
			title="Internet"
			description="Connection to the internet"
			rows={up.data?.v ? [
				['Status', up.data.status === 'no-internet' ? 'Connected, but no internet' : 'Up'],
				['Connected through', netWithDevice(up.data.v.name, up.data.v.l3_device)],
				['Address on that connection', up.data.v['ipv4-address']?.[0]?.address ?? 'none'],
				['Connected for', duration(up.data.v.uptime ?? 0)]
			] : undefined}
		/>
	{/if}

	<KvCard
		title="Router"
		description="Detected from the device itself"
		rows={brd.data && ([
			['Model', brd.data.model],
			['Processor', brd.data.system],
			['Board ID', brd.data.board_name],
			['Hostname', brd.data.hostname],
			['Platform', brd.data.release.target]
		].filter((r) => r[1]) as [string, string][])}
	/>

	<KvCard
		title="System"
		description="Firmware and load"
		rows={info.data && brd.data && [
			['Firmware', brd.data.release.description],
			['Kernel', brd.data.kernel ?? 'n/a'],
			['Uptime', duration(info.data.uptime)],
			['CPU load (1, 5, 15 min)', info.data.load.map((l) => (l / 65536).toFixed(2)).join('  ')]
		]}
	/>

	<KvCard
		title="Memory and storage"
		description="Memory, flash storage and temporary files"
		rows={info.data && [
			['Memory used', `${memPct}% (${mb(info.data.memory.available)} free)`],
			['Flash storage used', `${flashPct}% (${kb(info.data.root.free)} free)`],
			['Temporary storage free', kb(info.data.tmp.free)]
		]}
	/>

	{#if zt.data?.v}
		<KvCard
			title="ZeroTier"
			description="Remote access over the ZeroTier network"
			rows={[
				['Status', zt.data.v[0]?.status],
				['Address', zt.data.v[0]?.assignedAddresses?.[0]?.split('/')[0]]
			]}
		/>
	{/if}
</div>
<div class="mt-4"><EventsCard /></div>
