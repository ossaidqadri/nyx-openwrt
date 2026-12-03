<script lang="ts">
	import { toast } from 'svelte-sonner';
	import ScanJoin from '$lib/components/scan-join.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { useWifiUplink, useWired, type WiredProto, wiredProblem } from '$lib/internet';
	import { stage } from '$lib/stage';
	import type { AirNet } from '$lib/status';
	import { list, ofType, uci } from '$lib/uci';
	import { setOptions } from '$lib/uci-write';
	import { radioForBand, setUplinkNetwork } from '$lib/wifi-write';

	type Method = WiredProto | 'wifi';
	const methods: { id: Method; title: string; text: string }[] = [
		{ id: 'dhcp', title: 'Cable, automatic', text: 'Modem or ISP cable into the WAN port; the address arrives by itself. The usual choice.' },
		{ id: 'pppoe', title: 'PPPoE', text: 'Your provider gave you a username and password.' },
		{ id: 'static', title: 'Cable, fixed address', text: 'Your provider gave you an address, gateway and DNS.' },
		{ id: 'wifi', title: 'Another router over Wi-Fi', text: 'Join a nearby network as the internet source, with no cable.' }
	];
	const steps = ['Connection', 'Details', 'Your Wi-Fi', 'Review'];

	let step = $state(0);
	let method = $state<Method | null>(null);
	let v = $state<Record<string, string>>({});
	let joined = $state<{ ssid: string; encryption: string; key: string; band: number } | null>(null);
	let scanOpen = $state(false);
	let wssid = $state('');
	let wkey = $state('');
	let skipWifi = $state(false);
	let busy = $state(false);

	const set = (k: string) => (e: Event) => (v[k] = (e.currentTarget as HTMLInputElement).value);
	const wiredFields: Record<WiredProto, { key: string; label: string; type?: string; hint?: string }[]> = {
		dhcp: [{ key: 'hostname', label: 'Hostname to send (optional)' }],
		pppoe: [
			{ key: 'username', label: 'Username' },
			{ key: 'password', label: 'Password', type: 'password' }
		],
		static: [
			{ key: 'ipaddr', label: 'IPv4 address', hint: 'For example 203.0.113.9/24' },
			{ key: 'gateway', label: 'Gateway' },
			{ key: 'dns', label: 'DNS servers', hint: 'Separated by spaces' }
		]
	};

	function pick(n: AirNet) {
		const enc = n.encryption.toLowerCase();
		joined = {
			ssid: n.ssid,
			band: n.band,
			key: '',
			encryption: enc.includes('none') || enc.includes('open') ? 'none' : enc.includes('wpa3') && !enc.includes('wpa2') ? 'sae' : 'psk2'
		};
	}
	const choose = (m: Method) => {
		method = m;
		v = {};
		joined = null;
	};
	function next() {
		if (step === 0 && !method) return toast.error('Choose how you connect to the internet');
		if (step === 1) {
			if (method === 'wifi') {
				if (!joined) return toast.error('Pick a network to join');
				if (joined.encryption !== 'none' && joined.key.length < 8) return toast.error('The Wi-Fi password is at least 8 characters');
			} else {
				const problem = wiredProblem(method as WiredProto, v);
				if (problem) return toast.error(problem);
			}
		}
		if (step === 2 && !skipWifi && (!wssid.trim() || wkey.length < 8))
			return toast.error('Enter a name and a password of at least 8 characters, or skip this step');
		step += 1;
	}

	async function finish() {
		busy = true;
		try {
			await stage(async () => {
				if (method === 'wifi' && joined) {
					await setUplinkNetwork({ device: await radioForBand(joined.band), ssid: joined.ssid, encryption: joined.encryption, key: joined.key });
					await useWifiUplink();
				} else if (method && method !== 'wifi') await useWired(method, v, '');
				if (!skipWifi) {
					const aps = ofType(await uci('wireless'), 'wifi-iface').filter(
						(s) => s.v.mode === 'ap' && list(s.v.network).includes('lan') && s.v.multi_ap !== '1'
					);
					for (const ap of aps)
						await setOptions('wireless', ap.name, { ssid: wssid.trim(), key: wkey, encryption: 'sae-mixed' });
				}
			});
			step = 4;
		} catch {
			// stage() already toasted
		} finally {
			busy = false;
		}
	}
	const describe = $derived(
		method === 'wifi' ? `Wi-Fi: join "${joined?.ssid}"` : (methods.find((m) => m.id === method)?.title ?? '')
	);
</script>

<div class="grid max-w-2xl gap-4">
	<ol class="flex flex-wrap gap-2 text-sm">
		{#each steps as s, i (s)}
			<li class="rounded-full border px-3 py-1 {i === Math.min(step, 3) ? 'bg-primary text-primary-foreground' : i < step ? 'text-foreground' : 'text-muted-foreground'}">
				{i + 1}. {s}
			</li>
		{/each}
	</ol>

	{#if step === 0}
		<div class="grid gap-3 sm:grid-cols-2">
			{#each methods as m (m.id)}
				<button type="button" class="text-left" onclick={() => choose(m.id)}>
					<Card.Root class={method === m.id ? 'border-primary ring-2 ring-primary' : ''}>
						<Card.Header>
							<Card.Title>{m.title}</Card.Title>
							<Card.Description>{m.text}</Card.Description>
						</Card.Header>
					</Card.Root>
				</button>
			{/each}
		</div>
	{:else if step === 1}
		<Card.Root>
			<Card.Header><Card.Title>{methods.find((m) => m.id === method)?.title}</Card.Title></Card.Header>
			<Card.Content class="grid gap-3">
				{#if method === 'wifi'}
					<div class="flex items-center gap-3">
						<Button variant="outline" onclick={() => (scanOpen = true)}>{joined ? 'Pick another network' : 'Scan for networks'}</Button>
						{#if joined}<span class="text-sm">Selected: <b>{joined.ssid}</b></span>{/if}
					</div>
					{#if joined && joined.encryption !== 'none'}
						<div class="grid gap-1.5">
							<Label for="wk">Password of {joined.ssid}</Label>
							<Input id="wk" type="password" bind:value={joined.key} />
						</div>
					{/if}
				{:else if method === 'dhcp' || method === 'pppoe' || method === 'static'}
					{#each wiredFields[method] as f (f.key)}
						<div class="grid gap-1.5">
							<Label for={f.key}>{f.label}</Label>
							<Input id={f.key} type={f.type ?? 'text'} value={v[f.key] ?? ''} oninput={set(f.key)} />
							{#if f.hint}<p class="text-xs text-muted-foreground">{f.hint}</p>{/if}
						</div>
					{/each}
				{/if}
			</Card.Content>
		</Card.Root>
	{:else if step === 2}
		<Card.Root>
			<Card.Header>
				<Card.Title>Your Wi-Fi</Card.Title>
				<Card.Description>The name and password your phones and laptops use. Applies to every band.</Card.Description>
			</Card.Header>
			<Card.Content class="grid gap-3">
				<div class="grid gap-1.5"><Label for="ws">Network name</Label><Input id="ws" bind:value={wssid} disabled={skipWifi} /></div>
				<div class="grid gap-1.5"><Label for="wp">Password</Label><Input id="wp" type="password" bind:value={wkey} disabled={skipWifi} /></div>
				<label class="flex items-center gap-2 text-sm">
					<input type="checkbox" bind:checked={skipWifi} /> Keep my current Wi-Fi settings
				</label>
			</Card.Content>
		</Card.Root>
	{:else if step === 3}
		<Card.Root>
			<Card.Header><Card.Title>Review</Card.Title></Card.Header>
			<Card.Content class="grid gap-1 text-sm">
				<div>Internet: <b>{describe}</b></div>
				<div>Wi-Fi: <b>{skipWifi ? 'unchanged' : `"${wssid}" with the new password`}</b></div>
				<p class="pt-2 text-muted-foreground">
					Finishing stages these changes. Then press Apply in the banner; if the router stops answering afterwards, it rolls back by itself.
				</p>
			</Card.Content>
		</Card.Root>
	{:else}
		<Card.Root>
			<Card.Header>
				<Card.Title>Staged</Card.Title>
				<Card.Description>Press Apply in the banner above to make the setup live. Reconnect your devices if you changed the Wi-Fi name or password.</Card.Description>
			</Card.Header>
		</Card.Root>
	{/if}

	{#if step < 4}
		<div class="flex justify-between">
			<Button variant="outline" disabled={step === 0 || busy} onclick={() => (step -= 1)}>Back</Button>
			{#if step < 3}
				<Button onclick={next}>Next</Button>
			{:else}
				<Button disabled={busy} onclick={finish}>Stage setup</Button>
			{/if}
		</div>
	{/if}
</div>
<ScanJoin bind:open={scanOpen} onpick={pick} />
