<script lang="ts">
	import CableIcon from '@lucide/svelte/icons/cable';
	import GlobeIcon from '@lucide/svelte/icons/globe';
	import ListIcon from '@lucide/svelte/icons/list';
	import NetworkIcon from '@lucide/svelte/icons/network';
	import RadioTowerIcon from '@lucide/svelte/icons/radio-tower';
	import RouterIcon from '@lucide/svelte/icons/router';
	import SearchIcon from '@lucide/svelte/icons/search';
	import SignalHighIcon from '@lucide/svelte/icons/signal-high';
	import SignalLowIcon from '@lucide/svelte/icons/signal-low';
	import SignalMediumIcon from '@lucide/svelte/icons/signal-medium';
	import WifiIcon from '@lucide/svelte/icons/wifi';
	import type { Component, Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { board, devices, radios, switchPorts, sysInfo, uplink } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import { buttonVariants } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as InputGroup from '$lib/components/ui/input-group';
	import * as Popover from '$lib/components/ui/popover';
	import { Progress } from '$lib/components/ui/progress';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import * as Tabs from '$lib/components/ui/tabs';
	import { duration, mbit } from '$lib/format';
	import { mesh } from '$lib/mesh';
	import { netName } from '$lib/names.svelte';
	import { dhcpConfig, interfaces } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import {
		buildMap,
		type MapAccessPoint,
		type MapBand,
		type MapDevice,
		type MapSatellite,
		type Quality
	} from '$lib/topology';
	import { routerStatus } from '$lib/ubus.svelte';
	import { cn } from '$lib/utils';

	const map = poll(
		'Network map',
		async () => {
			const [up, b, info, r, d, nets, dhcp, ports, status] = await Promise.all([
				uplink(),
				board(),
				sysInfo(),
				radios(),
				devices(),
				interfaces(),
				dhcpConfig().catch(() => null),
				switchPorts(),
				routerStatus()
			]);
			const m = await mesh(d).catch(() => null);
			return buildMap({
				uplink: up && { name: up.name, proto: nets.find((n) => n.name === up.name)?.proto, ip: up['ipv4-address']?.[0]?.address, device: up.l3_device },
				noInternet: status === 'no-internet',
				router: {
					name: b.hostname,
					model: b.model,
					firmware: b.release.description,
					uptime: info.uptime,
					memPct: Math.round(((info.memory.total - info.memory.available) / info.memory.total) * 100)
				},
				radios: r,
				devices: d,
				networks: nets.flatMap((n) => n.ipv4.map((cidr) => ({ name: n.name, cidr }))),
				satellites: m?.running ? m.satellites : [],
				satelliteDevices: m?.running ? m.clients : [],
				accessPoints: dhcp?.statics.filter((h) => h.ap) ?? [],
				ports: ports ?? undefined
			});
		},
		10000,
		['net', 'wifi']
	);

	let view = $state('map');
	let query = $state('');
	const q = $derived(query.trim().toLowerCase());
	const hit = (d: MapDevice) =>
		!q || [d.name, d.ip, d.mac].some((v) => v.toLowerCase().includes(q));
	const wiredCount = $derived(map.data?.wired.reduce((n, w) => n + w.devices.length, 0) ?? 0);
	const apCount = $derived(map.data?.accessPoints.reduce((n, a) => n + a.devices.length, 0) ?? 0);
	const wiredPorts = $derived(
		[...new Set(map.data?.wired.flatMap((w) => w.devices.flatMap((d) => (d.port ? [d.port] : []))))].sort()
	);

	const QUALITY: Record<Quality, { word: string; icon: Component; tone: string }> = {
		great: { word: 'Strong signal', icon: SignalHighIcon, tone: 'text-emerald-500' },
		good: { word: 'Fair signal', icon: SignalMediumIcon, tone: 'text-amber-500' },
		weak: { word: 'Weak signal', icon: SignalLowIcon, tone: 'text-destructive' }
	};
	type NodeOpts = { count?: number; status?: { label: string; bad: boolean }; body?: Snippet; glow?: boolean };
	type Column = { key: string; band?: MapBand; ap?: MapAccessPoint; wired?: true; sat?: MapSatellite };
	const columns = $derived<Column[]>(
		map.data
			? [
					...map.data.bands.map((band) => ({ key: `b-${band.band}`, band })),
					...map.data.accessPoints.map((ap) => ({ key: `a-${ap.mac}`, ap })),
					...(map.data.wired.length ? [{ key: 'wired', wired: true as const }] : []),
					...map.data.satellites.map((sat) => ({ key: `s-${sat.name}`, sat }))
				]
			: []
	);
	const netLabel = (n: string) => (n ? netName(n) : 'Other addresses');
</script>

{#snippet node(icon: Component, title: string, subtitle: string, o: NodeOpts = {})}
	{@const Icon = icon}
	<Card.Root class={cn('w-72 gap-3 py-4', o.glow && 'shadow-primary/40 shadow-[0_0_32px_-8px]')}>
		<Card.Header class="flex items-center gap-3 px-4">
			<span class="bg-muted text-foreground flex size-9 shrink-0 items-center justify-center rounded-lg">
				<Icon class="size-4" />
			</span>
			<div class="min-w-0 flex-1">
				<Card.Title class="truncate text-sm">{title}</Card.Title>
				<Card.Description class="truncate text-xs">{subtitle}</Card.Description>
			</div>
			{#if o.status}
				<Badge variant={o.status.bad ? 'destructive' : 'default'}>{o.status.label}</Badge>
			{:else if o.count !== undefined}
				<Badge variant="secondary">{o.count}</Badge>
			{/if}
		</Card.Header>
		{#if o.body}<Card.Content class="px-4">{@render o.body()}</Card.Content>{/if}
	</Card.Root>
{/snippet}

{#snippet link(live: boolean)}
	<div class={cn('mx-auto h-8 w-0.5', live ? 'flow' : 'bg-border')} aria-hidden="true"></div>
{/snippet}

{#snippet chip(d: MapDevice)}
	{@const qa = d.quality ? QUALITY[d.quality] : null}
	{@const Icon = qa?.icon ?? CableIcon}
	<Popover.Root>
		<Popover.Trigger
			class={cn(
				buttonVariants({ variant: 'outline', size: 'sm' }),
				'w-full justify-start gap-2 font-normal transition-opacity',
				!hit(d) && 'opacity-30',
				q && hit(d) && 'ring-primary ring-2'
			)}
		>
			<Icon class={cn('size-3.5', qa?.tone ?? 'text-muted-foreground')} />
			<span class="min-w-0 flex-1 truncate text-left">{d.name || d.mac}</span>
			{#if d.ip}<span class="text-muted-foreground font-mono text-[11px]">{d.ip}</span>{/if}
		</Popover.Trigger>
		<Popover.Content class="w-72 text-sm">
			<Popover.Header>
				<Popover.Title>{d.name || 'Unnamed device'}</Popover.Title>
				<Popover.Description>{qa ? qa.word : 'Not on this router’s Wi-Fi'}</Popover.Description>
			</Popover.Header>
			<dl class="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
				{#if d.ip}<dt class="text-muted-foreground">Address</dt><dd class="font-mono">{d.ip}</dd>{/if}
				{#if d.ip}<dt class="text-muted-foreground">Hardware ID</dt><dd class="font-mono">{d.mac}</dd>{/if}
				{#if d.port}<dt class="text-muted-foreground">Port</dt><dd>{d.port}</dd>{/if}
				{#if d.signal !== undefined}
					<dt class="text-muted-foreground">Signal</dt><dd>{d.signal} dBm</dd>
				{/if}
				{#if d.rx || d.tx}
					<dt class="text-muted-foreground">Speed</dt><dd>{mbit(d.tx)} down, {mbit(d.rx)} up</dd>
				{/if}
			</dl>
			{#if d.ip}
				<a href={resolve('/devices')} class={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'mt-3 w-full')}>
					Open in Devices
				</a>
			{/if}
		</Popover.Content>
	</Popover.Root>
{/snippet}

{#snippet chips(list: MapDevice[], empty: string)}
	{#if list.length}
		<ul class="flex w-72 flex-col gap-1.5">
			{#each list as d (d.mac)}<li>{@render chip(d)}</li>{/each}
		</ul>
	{:else}
		<p class="text-muted-foreground w-72 text-center text-xs">{empty}</p>
	{/if}
{/snippet}

<div class="flex flex-col gap-4">
	<Card.Root>
		<Card.Header class="flex flex-wrap items-center gap-3">
			<div class="min-w-0 flex-1">
				<Card.Title>Network map</Card.Title>
				<Card.Description>
					{#if map.data}
						{map.data.total} devices: {map.data.bands.reduce((n, b) => n + b.devices.length, 0)} on Wi-Fi,
						{apCount ? `${apCount} behind access points,` : ''}
						{wiredCount} by cable or another route{map.data.satellites.length ? ', the rest on satellites' : ''}.
						Click a device for details.
					{:else}
						Reading the network…
					{/if}
				</Card.Description>
			</div>
			<InputGroup.Root class="w-56">
				<InputGroup.Addon><SearchIcon /></InputGroup.Addon>
				<InputGroup.Input placeholder="Find a device" bind:value={query} />
			</InputGroup.Root>
			<Tabs.Root bind:value={view}>
				<Tabs.List>
					<Tabs.Trigger value="map" class="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"><NetworkIcon />Map</Tabs.Trigger>
					<Tabs.Trigger value="list" class="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm dark:data-[state=active]:bg-primary dark:data-[state=active]:text-primary-foreground"><ListIcon />List</Tabs.Trigger>
				</Tabs.List>
			</Tabs.Root>
		</Card.Header>
	</Card.Root>

	{#if !map.data}
		<Skeleton class="h-96 w-full" />
	{:else if view === 'map'}
		{@const m = map.data}
		<div class="overflow-x-auto pb-4">
			<div class="mx-auto flex w-max min-w-full flex-col items-center py-2">
				{#snippet netBody()}
					<div class="flex flex-wrap gap-1.5">
						{#if m.internet.kind === 'cgnat'}<Badge variant="outline">Shared address</Badge>{/if}
						{#if m.internet.kind === 'private'}<Badge variant="outline">Behind another router</Badge>{/if}
						{#if m.internet.wifi}<Badge variant="outline">Joined {m.internet.wifi.ssid}{m.internet.wifi.signal ? `, ${m.internet.wifi.signal} dBm` : ''}</Badge>{/if}
					</div>
				{/snippet}
				{@render node(
					GlobeIcon,
					'Internet',
					m.internet.up ? `By ${m.internet.via}${m.internet.address ? `, ${m.internet.address}` : ''}` : 'Not connected',
					{
						status: { label: m.internet.online ? 'Online' : m.internet.up ? 'No internet' : 'Offline', bad: !m.internet.online },
						body: m.internet.kind === 'cgnat' || m.internet.kind === 'private' || m.internet.wifi ? netBody : undefined
					}
				)}
				{@render link(m.internet.online)}
				{#snippet routerBody()}
					<div class="flex flex-col gap-2 text-xs">
						{#if m.router.uptime}<span class="text-muted-foreground">Up {duration(m.router.uptime)}</span>{/if}
						{#if m.router.memPct !== undefined}
							<div class="flex items-center gap-2">
								<span class="text-muted-foreground w-16">Memory</span>
								<Progress value={m.router.memPct} class="h-1.5 flex-1" />
								<span class="w-8 text-right">{m.router.memPct}%</span>
							</div>
						{/if}
					</div>
				{/snippet}
				{@render node(RouterIcon, m.router.name || 'Router', [m.router.model, m.router.firmware].filter(Boolean).join(', '), { body: routerBody, glow: true })}
				{#if columns.length}{@render link(m.internet.online)}{/if}

				<div class="flex justify-center">
					{#each columns as col, i (col.key)}
						<div class="relative flex flex-col items-center px-3 pt-8">
							<span class={cn('absolute top-0 left-1/2 h-8 w-0.5 -translate-x-1/2', m.internet.online ? 'flow' : 'bg-border')} aria-hidden="true"></span>
							{#if columns.length > 1}
								<span
									class="bg-border absolute top-0 h-0.5"
									style:left={i === 0 ? '50%' : '0'}
									style:right={i === columns.length - 1 ? '50%' : '0'}
									aria-hidden="true"
								></span>
							{/if}
							{#if col.band}
								{@const b = col.band}
								{#snippet bandBody()}
									<div class="flex flex-wrap gap-1">
										{#each b.ssids as s (s)}<Badge variant="outline">{s}</Badge>{:else}<span class="text-muted-foreground text-xs">No network on this band</span>{/each}
									</div>
								{/snippet}
								{@render node(WifiIcon, `Wi-Fi ${b.band}`, b.channel ? `Channel ${b.channel}` : 'Channel n/a', { count: b.devices.length, body: bandBody })}
								{@render link(b.devices.length > 0)}
								{@render chips(b.devices, 'No devices connected')}
							{:else if col.ap}
								{@const a = col.ap}
								{@render node(RouterIcon, a.name || a.ip, a.port ? `Access point on ${a.port}` : 'Access point, port not seen', {
									count: a.devices.length + a.unsure.length
								})}
								{@render link(a.devices.length + a.unsure.length > 0)}
								<div class="flex w-72 flex-col gap-3">
									{#if a.devices.length || !a.unsure.length}
										{@render chips(
											a.devices,
											a.port ? 'No devices seen on its port yet' : 'Its port hasn’t been seen, so its devices are listed with cable'
										)}
									{/if}
									{#if a.unsure.length}
										<div class="flex flex-col gap-1.5">
											<span class="text-muted-foreground text-xs font-medium">Port not seen: its Wi-Fi or a cable</span>
											{@render chips(a.unsure, '')}
										</div>
									{/if}
								</div>
							{:else if col.wired}
								{@render node(
									CableIcon,
									'Cable and other routes',
									wiredPorts.length ? `Seen on ${wiredPorts.join(', ')}` : 'Cable, or an access point’s Wi-Fi',
									{ count: wiredCount }
								)}
								{@render link(wiredCount > 0)}
								<div class="flex w-72 flex-col gap-3">
									{#each m.wired as w (w.network)}
										<div class="flex flex-col gap-1.5">
											<span class="text-muted-foreground text-xs font-medium">{netLabel(w.network)}</span>
											{@render chips(w.devices, '')}
										</div>
									{/each}
								</div>
							{:else if col.sat}
								{@const s = col.sat}
								{@render node(
									RadioTowerIcon,
									s.name,
									s.online ? `Mesh link ${s.link ?? 'n/a'} dBm` : 'Not reachable',
									{ count: s.devices.length }
								)}
								{@render link(s.online)}
								{@render chips(s.devices, s.online ? 'No devices connected' : 'Offline')}
							{/if}
						</div>
					{/each}
				</div>
			</div>
		</div>
		<p class="text-muted-foreground flex flex-wrap items-center justify-center gap-4 text-xs">
			{#each Object.values(QUALITY) as qa (qa.word)}
				{@const Icon = qa.icon}
				<span class="flex items-center gap-1"><Icon class={cn('size-3.5', qa.tone)} />{qa.word}</span>
			{/each}
			<span class="flex items-center gap-1"><CableIcon class="size-3.5" />Cable or another route</span>
		</p>
	{:else}
		{@const m = map.data}
		<Card.Root>
			<Card.Content class="flex flex-col gap-4 text-sm">
				{#each m.bands as b (b.band)}
					<section>
						<h3 class="font-medium">Wi-Fi {b.band} <span class="text-muted-foreground">({b.ssids.join(', ') || 'no network'})</span></h3>
						<ul class="mt-1 ml-3 border-l pl-4">
							{#each b.devices.filter(hit) as d (d.mac)}
								<li class="py-0.5">{d.name || d.mac} <span class="text-muted-foreground">{d.ip}{d.signal !== undefined ? `, ${d.signal} dBm` : ''}</span></li>
							{:else}<li class="text-muted-foreground py-0.5">None</li>{/each}
						</ul>
					</section>
				{/each}
				{#each m.wired as w (w.network)}
					<section>
						<h3 class="font-medium">{netLabel(w.network)}</h3>
						<ul class="mt-1 ml-3 border-l pl-4">
							{#each w.devices.filter(hit) as d (d.mac)}
								<li class="py-0.5">{d.name || d.mac} <span class="text-muted-foreground">{d.ip}</span></li>
							{/each}
						</ul>
					</section>
				{/each}
				{#each m.accessPoints as a (a.mac)}
					<section>
						<h3 class="font-medium">{a.name || a.ip} <span class="text-muted-foreground">(access point{a.port ? ` on ${a.port}` : ''})</span></h3>
						<ul class="mt-1 ml-3 border-l pl-4">
							{#each [...a.devices, ...a.unsure].filter(hit) as d (d.mac)}
								<li class="py-0.5">
									{d.name || d.mac} <span class="text-muted-foreground">{d.ip}{a.unsure.includes(d) ? ', port not seen' : ''}</span>
								</li>
							{:else}<li class="text-muted-foreground py-0.5">None seen</li>{/each}
						</ul>
					</section>
				{/each}
				{#each m.satellites as s (s.name)}
					<section>
						<h3 class="font-medium">{s.name} <span class="text-muted-foreground">({s.online ? 'online' : 'offline'})</span></h3>
						<ul class="mt-1 ml-3 border-l pl-4">
							{#each s.devices.filter(hit) as d (d.mac)}
								<li class="py-0.5">{d.name} <span class="text-muted-foreground">{d.signal !== undefined ? `${d.signal} dBm` : ''}</span></li>
							{/each}
						</ul>
					</section>
				{/each}
			</Card.Content>
		</Card.Root>
	{/if}
</div>

<style>
	/* Packets travelling down a live link. */
	.flow {
		background: repeating-linear-gradient(to bottom, var(--primary) 0 4px, transparent 4px 10px);
		background-size: 100% 20px;
		animation: flow 0.9s linear infinite;
	}
	@keyframes flow {
		to {
			background-position: 0 20px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.flow {
			animation: none;
		}
	}
</style>
