<script lang="ts">
	import { board, sysInfo, uplink, zerotier } from '$lib/api';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { duration, kb, mb } from '$lib/format';
	import { poll } from '$lib/poll.svelte';

	const info = poll('System info', sysInfo);
	const brd = poll('Board', board, 60000);
	const up = poll('Uplink', async () => ({ v: await uplink() }));
	const zt = poll('ZeroTier', async () => ({ v: await zerotier() }));

	const memPct = $derived(
		info.data
			? Math.round(((info.data.memory.total - info.data.memory.available) / info.data.memory.total) * 100)
			: 0
	);
	const flashPct = $derived(info.data ? Math.round((info.data.root.used / info.data.root.total) * 100) : 0);
</script>

{#snippet row(label: string, value: string | undefined)}
	<div class="flex justify-between gap-4 py-1 text-sm">
		<span class="text-muted-foreground">{label}</span>
		{#if value === undefined}<Skeleton class="h-4 w-24" />{:else}<span class="text-right">{value}</span>{/if}
	</div>
{/snippet}

<div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
	<Card.Root>
		<Card.Header>
			<Card.Title>Internet</Card.Title>
			<Card.Description>Connection to the internet</Card.Description>
		</Card.Header>
		<Card.Content>
			{#if up.data && !up.data.v}
				<Badge variant="destructive">Down</Badge>
			{:else}
				{@render row('Status', up.data ? 'Up' : undefined)}
				{@render row('Connected through', up.data?.v ? `${up.data.v.name} (${up.data.v.l3_device})` : undefined)}
				{@render row('Address on that connection', up.data?.v?.['ipv4-address']?.[0]?.address)}
				{@render row('Connected for', up.data?.v?.uptime !== undefined ? duration(up.data.v.uptime) : undefined)}
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>System</Card.Title>
			<Card.Description>{brd.data?.model ?? ' '}</Card.Description>
		</Card.Header>
		<Card.Content>
			{@render row('Firmware', brd.data?.release.description)}
			{@render row('Uptime', info.data ? duration(info.data.uptime) : undefined)}
			{@render row('CPU load (1, 5, 15 min)', info.data ? info.data.load.map((l) => (l / 65536).toFixed(2)).join('  ') : undefined)}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Memory and storage</Card.Title>
			<Card.Description>Memory, flash storage and temporary files</Card.Description>
		</Card.Header>
		<Card.Content>
			{@render row('Memory used', info.data ? `${memPct}% (${mb(info.data.memory.available)} free)` : undefined)}
			{@render row('Flash storage used', info.data ? `${flashPct}% (${kb(info.data.root.free)} free)` : undefined)}
			{@render row('Temporary storage free', info.data ? kb(info.data.tmp.free) : undefined)}
		</Card.Content>
	</Card.Root>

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

