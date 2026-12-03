<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { radios } from '$lib/api';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import ScanJoin from '$lib/components/scan-join.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { duration } from '$lib/format';
	import { useWifiUplink, useWired, type WiredProto } from '$lib/internet';
	import { protocolLabel, securityOptions } from '$lib/labels';
	import { interfaces } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import type { AirNet } from '$lib/status';
	import { list, uci } from '$lib/uci';
	import { ipv4, ipv4Cidr } from '$lib/validate';
	import { radioForBand, setUplinkNetwork } from '$lib/wifi-write';

	const ifs = poll('Interfaces', interfaces, 5000);
	const wifi = poll('Wi-Fi', radios, 15000);
	const joined = $derived(wifi.data?.find((r) => r.mode === 'Uplink'));
	/** The interface that currently holds the default route is the one the internet comes through. */
	const active = $derived(ifs.data?.find((i) => i.gateway));
	const activeMethod = $derived(
		!active ? '' : active.name === 'wwan' ? 'wifi' : active.proto === 'pppoe' ? 'pppoe' : active.proto
	);

	const macField: FormField = {
		key: 'macaddr',
		label: 'MAC address to use',
		hint: 'Only if your provider locks the line to one device. Leave empty to keep the current one'
	};
	const forms: Record<WiredProto, { title: string; fields: FormField[] }> = {
		dhcp: {
			title: 'Cable, automatic address',
			fields: [{ key: 'hostname', label: 'Hostname to send', hint: 'Optional' }, macField]
		},
		pppoe: {
			title: 'PPPoE (username and password from your provider)',
			fields: [
				{ key: 'username', label: 'Username' },
				{ key: 'password', label: 'Password', type: 'password' },
				macField
			]
		},
		static: {
			title: 'Cable, fixed address',
			fields: [
				{ key: 'ipaddr', label: 'IPv4 address', hint: 'Address or address/prefix, for example 203.0.113.9/24' },
				{ key: 'netmask', label: 'IPv4 netmask', hint: 'Leave empty when the address has a /prefix' },
				{ key: 'gateway', label: 'Gateway' },
				{ key: 'dns', label: 'DNS servers', hint: 'Separated by spaces' },
				macField
			]
		}
	};

	let open = $state(false);
	let proto = $state<WiredProto>('dhcp');
	let initial = $state<Record<string, string | boolean>>({});
	async function openWired(p: WiredProto) {
		const wan = (await uci('network')).find((s) => s.name === 'wan');
		const dev = (await uci('network')).find((s) => s.type === 'device' && s.v.name === wan?.v.device);
		initial = {
			...Object.fromEntries(['hostname', 'username', 'password', 'ipaddr', 'netmask', 'gateway', 'dns'].map((k) => [k, wan?.v.proto === p ? list(wan?.v[k]).join(' ') : ''])),
			macaddr: String(dev?.v.macaddr ?? '')
		};
		proto = p;
		open = true;
	}
	async function saveWired(v: Record<string, string | boolean>) {
		const s = (k: string) => String(v[k] ?? '').trim();
		if (proto === 'pppoe' && (!s('username') || !s('password'))) {
			toast.error('Enter the username and password from your provider');
			throw new Error('invalid');
		}
		if (proto === 'static' && (!ipv4Cidr.test(s('ipaddr')) || (s('gateway') && !ipv4.test(s('gateway'))))) {
			toast.error('Check the address and gateway');
			throw new Error('invalid');
		}
		if (s('macaddr') && !/^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(s('macaddr'))) {
			toast.error('MAC address looks like aa:bb:cc:dd:ee:ff');
			throw new Error('invalid');
		}
		await stage(() =>
			useWired(proto, Object.fromEntries(Object.keys(v).map((k) => [k, s(k)])), s('macaddr'))
		);
	}

	let scanOpen = $state(false);
	let wifiOpen = $state(false);
	let wifiInitial = $state<Record<string, string | boolean>>({});
	let band = $state(2);
	const wifiFields: FormField[] = [
		{ key: 'ssid', label: 'Network name (SSID)' },
		{ key: 'encryption', label: 'Security', type: 'select', options: securityOptions },
		{ key: 'key', label: 'Password', type: 'password', hint: 'Ignored for open networks' }
	];
	function pick(n: AirNet) {
		const enc = n.encryption.toLowerCase();
		band = n.band;
		wifiInitial = {
			ssid: n.ssid,
			encryption: enc.includes('none') || enc.includes('open') ? 'none' : enc.includes('wpa3') && !enc.includes('wpa2') ? 'sae' : 'psk2',
			key: ''
		};
		wifiOpen = true;
	}
	async function saveWifi(v: Record<string, string | boolean>) {
		if (v.encryption !== 'none' && String(v.key).length < 8) {
			toast.error('Password must be at least 8 characters');
			throw new Error('invalid');
		}
		await stage(async () => {
			await setUplinkNetwork({
				device: await radioForBand(band),
				ssid: String(v.ssid).trim(),
				encryption: String(v.encryption),
				key: String(v.key)
			});
			await useWifiUplink();
		});
	}

	const methods = [
		{ id: 'dhcp', title: 'Cable, automatic', text: 'Plug the modem or the ISP cable into the WAN port. The address arrives by itself.', go: () => openWired('dhcp') },
		{ id: 'pppoe', title: 'PPPoE', text: 'Your provider gave you a username and password. Common with DSL and fibre.', go: () => openWired('pppoe') },
		{ id: 'static', title: 'Cable, fixed address', text: 'Your provider gave you an address, gateway and DNS servers.', go: () => openWired('static') },
		{ id: 'wifi', title: 'Another router over Wi-Fi', text: 'Pick a nearby network and join it as the internet source, with no cable. Joining a different router replaces the old one in one step.', go: () => (scanOpen = true) }
	];
</script>

<div class="grid gap-6">
	<KvCard
		title="Internet connection"
		description="Where this router gets its internet from right now"
		rows={ifs.data && [
			['Connected through', active ? `${active.name} (${active.name === 'wwan' ? 'Wi-Fi' : protocolLabel(active.proto)})` : 'Nothing: no default route'],
			['Address', active?.ipv4.join(', ') || 'none'],
			['Gateway', active?.gateway ?? 'none'],
			...(joined ? ([['Joined Wi-Fi network', `${joined.ssid || 'not connected'}${joined.signal ? ` (${joined.signal} dBm)` : ''}`]] as [string, string][]) : []),
			['Up for', active?.uptime !== undefined ? duration(active.uptime) : 'n/a']
		]}
	/>

	<div class="grid gap-4 md:grid-cols-2">
		{#each methods as m (m.id)}
			<Card.Root>
				<Card.Header>
					<Card.Title class="flex items-center gap-2">
						{m.title}
						{#if activeMethod === m.id}<Badge>In use</Badge>{/if}
					</Card.Title>
					<Card.Description>{m.text}</Card.Description>
				</Card.Header>
				<Card.Footer>
					<Button variant={activeMethod === m.id ? 'outline' : 'default'} size="sm" onclick={m.go}>
						{activeMethod === m.id ? 'Change settings' : 'Use this'}
					</Button>
				</Card.Footer>
			</Card.Root>
		{/each}
	</div>
	<p class="max-w-2xl text-sm text-muted-foreground">
		Choosing a method stages the change and turns the other connection off. Press Apply to make it live; if the router
		stops answering afterwards, the change rolls back by itself. Your own Wi-Fi on the same band follows the other router's channel while you use it as the source.
	</p>
</div>

<FormDialog bind:open title={forms[proto].title} fields={forms[proto].fields} {initial} onsave={saveWired} />
<ScanJoin bind:open={scanOpen} onpick={pick} />
<FormDialog bind:open={wifiOpen} title="Join this network" fields={wifiFields} initial={wifiInitial} onsave={saveWifi} />
