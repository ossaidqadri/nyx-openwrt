<script lang="ts">
	import { untrack } from 'svelte';
	import TimeChart from '$lib/components/time-chart.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { netWithDevice } from '$lib/names.svelte';
	import { interfaces } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { connStats, ifaceStats, loadStats } from '$lib/status';

	const MAX = 120;
	type P = { t: Date } & Record<string, number | Date>;

	const ifs = poll('Interfaces', interfaces, 30000);
	const devices = $derived(
		(ifs.data ?? [])
			.filter((i) => i.up && i.device)
			.map((i) => ({ name: i.name, dev: i.device as string, uplink: !!i.gateway }))
	);
	let pick = $state<string>();
	const dev = $derived(pick ?? devices.find((d) => d.uplink)?.dev ?? devices[0]?.dev);

	// The router keeps only a short history, so merge each poll into a longer client-side buffer.
	function merge(buf: P[], add: P[]) {
		const seen = new Set(buf.map((p) => p.t.getTime()));
		return [...buf, ...add.filter((p) => !seen.has(p.t.getTime()))].slice(-MAX);
	}
	let net = $state<P[]>([]);
	let load = $state<P[]>([]);
	let conns = $state<P[]>([]);

	const netPoll = poll('Traffic', async () => (dev ? { dev, s: await ifaceStats(dev) } : null), 3000);
	const loadPoll = poll('Load', loadStats, 3000);
	const connPoll = poll('Connection counts', connStats, 3000);

	$effect(() => {
		const d = netPoll.data;
		if (!d) return;
		const pts: P[] = [];
		for (let i = 1; i < d.s.length; i++) {
			const [t0, rx0, , tx0] = d.s[i - 1] as number[];
			const [t1, rx1, , tx1] = d.s[i] as number[];
			const dt = (t1 ?? 0) - (t0 ?? 0);
			if (dt <= 0) continue;
			pts.push({
				t: new Date((t1 ?? 0) * 1000),
				rx: Math.max(0, (((rx1 ?? 0) - (rx0 ?? 0)) * 8) / dt / 1e6),
				tx: Math.max(0, (((tx1 ?? 0) - (tx0 ?? 0)) * 8) / dt / 1e6)
			});
		}
		net = merge(untrack(() => (dev === d.dev ? net : [])), pts);
	});
	$effect(() => {
		const add = loadPoll.data;
		load = merge(
			untrack(() => load),
			(add ?? []).map(([t, a, b, c]) => ({
				t: new Date((t ?? 0) * 1000),
				l1: (a ?? 0) / 100,
				l5: (b ?? 0) / 100,
				l15: (c ?? 0) / 100
			}))
		);
	});
	$effect(() => {
		const add = connPoll.data;
		conns = merge(
			untrack(() => conns),
			(add ?? []).map(([t, udp, tcp, other]) => ({
				t: new Date((t ?? 0) * 1000),
				tcp: tcp ?? 0,
				udp: udp ?? 0,
				other: other ?? 0
			}))
		);
	});
</script>

<div class="grid gap-4">
	<Card.Root>
		<Card.Header>
			<Card.Title>Network traffic (Mbit/s)</Card.Title>
			<Card.Description class="flex flex-wrap gap-2 pt-1">
				{#each devices as d (d.dev)}
					<Button size="sm" variant={dev === d.dev ? 'default' : 'outline'} onclick={() => (pick = d.dev)}>
						{netWithDevice(d.name, d.dev)}
					</Button>
				{/each}
			</Card.Description>
		</Card.Header>
		<Card.Content>
			<TimeChart
				data={net}
				series={[
					{ key: 'rx', label: 'Download', color: 'var(--chart-1)' },
					{ key: 'tx', label: 'Upload', color: 'var(--chart-3)' }
				]}
			/>
		</Card.Content>
	</Card.Root>
	<div class="grid gap-4 md:grid-cols-2">
		<Card.Root>
			<Card.Header><Card.Title>CPU load (average over 1, 5 and 15 minutes)</Card.Title></Card.Header>
			<Card.Content>
				<TimeChart
					data={load}
					series={[
						{ key: 'l1', label: '1 min', color: 'var(--chart-1)' },
						{ key: 'l5', label: '5 min', color: 'var(--chart-2)' },
						{ key: 'l15', label: '15 min', color: 'var(--chart-3)' }
					]}
				/>
			</Card.Content>
		</Card.Root>
		<Card.Root>
			<Card.Header><Card.Title>Active connections</Card.Title></Card.Header>
			<Card.Content>
				<TimeChart
					data={conns}
					series={[
						{ key: 'tcp', label: 'TCP', color: 'var(--chart-1)' },
						{ key: 'udp', label: 'UDP', color: 'var(--chart-2)' },
						{ key: 'other', label: 'Other', color: 'var(--chart-3)' }
					]}
				/>
			</Card.Content>
		</Card.Root>
	</div>
</div>
