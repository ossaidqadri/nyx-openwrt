<script lang="ts">
	import { exec, type Iface, uplink } from '$lib/api';
	import * as Alert from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { checkConnection, type Probe, type Step } from '$lib/connection';
	import { call } from '$lib/ubus.svelte';
	import { uci } from '$lib/uci';

	const probe: Probe = {
		uplink: async () => {
			const u = await uplink();
			if (!u) return null;
			return {
				device: u.l3_device,
				ip: u['ipv4-address']?.[0]?.address,
				gateway: (u as Iface).route?.find((r) => r.mask === 0)?.nexthop
			};
		},
		carrier: async (device) =>
			(await call<{ carrier?: boolean }>('network.device', 'status', { name: device })).carrier !==
			false,
		wanPort: async () => {
			const [wireless, dump] = await Promise.all([
				uci('wireless'),
				call<{ interface: { interface: string; device?: string }[] }>('network.interface', 'dump')
			]);
			const sta = wireless.find((s) => s.type === 'wifi-iface' && s.v.mode === 'sta' && s.v.disabled !== '1');
			if (sta) return { wifi: String(sta.v.ssid ?? 'the uplink network') };
			// OpenWrt's default name for the wired internet interface; other setups skip the cable step.
			return { device: dump.interface.find((i) => i.interface === 'wan')?.device };
		},
		exec
	};

	let steps = $state<Step[]>([]);
	let busy = $state(false);
	let ran = $state(false);
	const failed = $derived(steps.find((s) => !s.ok));

	async function run() {
		busy = true;
		ran = true;
		steps = [];
		await checkConnection(probe, (s) => steps.push(s));
		busy = false;
	}
</script>

<Card.Root class="max-w-3xl">
	<Card.Header>
		<Card.Title>Check my connection</Card.Title>
		<Card.Description>Goes from the cable to a name lookup and stops at the first thing that is wrong.</Card.Description>
	</Card.Header>
	<Card.Content class="grid gap-3">
		<div><Button disabled={busy} onclick={run}>{busy ? 'Checking…' : 'Check my connection'}</Button></div>
		{#each steps as s (s.id)}
			<div class="flex items-center gap-2 text-sm">
				<Badge variant={s.ok ? 'secondary' : 'destructive'}>{s.ok ? 'OK' : 'Problem'}</Badge>
				<span>{s.label}</span>
				{#if s.detail}<span class="font-mono text-xs text-muted-foreground">{s.detail}</span>{/if}
			</div>
		{/each}
		{#if failed?.advice}
			<Alert.Root variant="destructive"><Alert.Description>{failed.advice}</Alert.Description></Alert.Root>
		{:else if ran && !busy && steps.length}
			<Alert.Root><Alert.Description>Everything checks out. If a site still fails, the problem is that site or your device.</Alert.Description></Alert.Root>
		{/if}
	</Card.Content>
</Card.Root>
