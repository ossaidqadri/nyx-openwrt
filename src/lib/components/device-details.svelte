<script lang="ts">
	import type { Device } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { bytes } from '$lib/format';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { connections } from '$lib/status';
	import { bandwidth } from '$lib/system';
	import { quality } from '$lib/topology';
	import { ofType, uci } from '$lib/uci';
	import { addSection } from '$lib/uci-write';
	import { toHostLabel } from '$lib/validate';

	let { d, onpause, onbedtime }: { d: Device; onpause: () => void; onbedtime: () => void } = $props();

	// Only polled while the panel is open: this component is mounted inside it.
	const live = poll(
		'Device details',
		async () => {
			const [conns, usage, dhcp] = await Promise.all([
				connections().catch(() => null),
				bandwidth().catch(() => null),
				uci('dhcp').catch(() => [])
			]);
			const mine = (conns ?? []).filter((c) => d.ip && (c.src === d.ip || c.dst === d.ip));
			const top = [...mine].sort((a, b) => b.bytes - a.bytes).slice(0, 6);
			return {
				count: conns ? mine.length : null,
				top,
				usage: usage?.filter((u) => u.mac.toLowerCase() === d.mac).reduce((a, u) => ({ rx: a.rx + u.rx, tx: a.tx + u.tx }), { rx: 0, tx: 0 }),
				usageKnown: !!usage,
				reserved: ofType(dhcp, 'host').find((h) => String(h.v.mac ?? '').toLowerCase().includes(d.mac))
			};
		},
		5000
	);
	const WORD = { great: 'Strong signal', good: 'Fair signal', weak: 'Weak signal, may drop or slow down' };
	const mbit = (k?: number) => (k ? `${Math.round(k / 1000)} Mbit/s` : 'n/a');
	const keep = () =>
		stage(
			() => {
				// dnsmasq refuses a bad host name and DNS goes down for everyone, so only a clean one is written.
				const name = toHostLabel(d.name);
				return addSection('dhcp', 'host', { ...(name ? { name } : {}), mac: d.mac, ip: d.ip });
			},
			'Fixed address staged. Press Apply to make it live.'
		);
</script>

<div class="flex flex-col gap-4 px-4 text-sm">
	<dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5">
		<dt class="text-muted-foreground">Address</dt><dd class="font-mono">{d.ip || 'none'}</dd>
		<dt class="text-muted-foreground">Hardware ID</dt><dd class="font-mono">{d.mac}</dd>
		<dt class="text-muted-foreground">Connected by</dt><dd>{d.band ? `Wi-Fi ${d.band}` : 'Cable or another route'}</dd>
		{#if d.signal !== undefined}
			<dt class="text-muted-foreground">Signal</dt><dd>{d.signal} dBm, {WORD[quality(d.signal)]}</dd>
			<dt class="text-muted-foreground">Link speed</dt><dd>{mbit(d.tx)} to it, {mbit(d.rx)} from it</dd>
		{/if}
	</dl>

	<Separator />
	<section class="flex flex-col gap-1.5">
		<h3 class="font-medium">Data used</h3>
		{#if !live.data}<Skeleton class="h-5 w-40" />
		{:else if !live.data.usageKnown}<p class="text-muted-foreground">Needs the bandwidth monitor (nlbwmon).</p>
		{:else}<p>{bytes(live.data.usage?.rx ?? 0)} downloaded, {bytes(live.data.usage?.tx ?? 0)} uploaded this period</p>{/if}
	</section>

	<Separator />
	<section class="flex flex-col gap-1.5">
		<h3 class="font-medium">Open connections {#if live.data?.count != null}<Badge variant="secondary">{live.data.count}</Badge>{/if}</h3>
		{#if !live.data}<Skeleton class="h-16 w-full" />
		{:else if live.data.count === null}<p class="text-muted-foreground">Not readable on this router.</p>
		{:else if !live.data.top.length}<p class="text-muted-foreground">None right now.</p>
		{:else}
			<ul class="flex flex-col gap-1 font-mono text-xs">
				{#each live.data.top as c, i (i)}
					<li class="flex justify-between gap-2">
						<span class="truncate">{c.proto} {c.src === d.ip ? c.dst : c.src}{c.dport ? `:${c.dport}` : ''}</span>
						<span class="text-muted-foreground shrink-0">{bytes(c.bytes)}</span>
					</li>
				{/each}
			</ul>
		{/if}
	</section>

	<Separator />
	<div class="flex flex-wrap gap-2">
		<Button size="sm" variant="secondary" onclick={onpause}>Pause internet</Button>
		<Button size="sm" variant="secondary" onclick={onbedtime}>Bedtime</Button>
		{#if live.data && !live.data.reserved && d.ip}
			<Button size="sm" variant="outline" onclick={keep}>Keep this address</Button>
		{:else if live.data?.reserved}
			<Badge variant="outline">Fixed address {live.data.reserved.v.ip}</Badge>
		{/if}
	</div>
</div>
