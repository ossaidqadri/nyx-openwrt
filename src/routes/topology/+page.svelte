<script lang="ts">
	import { board, devices, radios, uplink } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { poll } from '$lib/poll.svelte';
	import { buildTopology, countDevices, type TopoNode } from '$lib/topology';

	const topo = poll(
		'Network map',
		async () => {
			const [up, b, r, d] = await Promise.all([uplink(), board(), radios(), devices()]);
			return buildTopology({
				uplink: up && { name: up.name, ip: up['ipv4-address']?.[0]?.address },
				routerName: b.hostname || b.model,
				radios: r,
				devices: d
			});
		},
		10000
	);
	const kindLabel: Record<TopoNode['kind'], string> = {
		internet: 'Internet',
		router: 'Router',
		band: 'Wi-Fi',
		wired: 'Cable',
		device: 'Device'
	};
</script>

{#snippet branch(n: TopoNode)}
	<li>
		<div class="flex flex-wrap items-center gap-2 py-1 text-sm">
			<Badge variant={n.kind === 'device' ? 'outline' : 'secondary'}>{kindLabel[n.kind]}</Badge>
			<span class="font-medium">{n.label}</span>
			{#if n.detail}<span class="text-muted-foreground">{n.detail}</span>{/if}
		</div>
		{#if n.children.length}
			<ul class="ml-3 border-l pl-4">
				{#each n.children as c (c.id)}{@render branch(c)}{/each}
			</ul>
		{/if}
	</li>
{/snippet}

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>Network map</Card.Title>
		<Card.Description>
			{topo.data
				? `${countDevices(topo.data)} devices. Wired devices are listed together: the router does not say which port each one is in.`
				: 'Reading the network…'}
		</Card.Description>
	</Card.Header>
	<Card.Content>
		{#if topo.data}
			<ul>{@render branch(topo.data)}</ul>
		{:else}
			<Skeleton class="h-40 w-full" />
		{/if}
	</Card.Content>
</Card.Root>
