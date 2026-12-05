<script lang="ts">
	import { toast } from 'svelte-sonner';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import WifiQrDialog from '$lib/components/wifi-qr-dialog.svelte';
	import { GUEST, type GuestOp, guestPlan, guestSections, validPassphrase } from '$lib/guest';
	import { interfaces } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { list, uci } from '$lib/uci';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';

	const cfg = poll(
		'Guest network',
		async () => {
			const [network, wireless, firewall, dhcp] = await Promise.all([
				uci('network'),
				uci('wireless'),
				uci('firewall'),
				uci('dhcp')
			]);
			const band = (b: unknown) => (b === '2g' ? '2.4 GHz' : b === '5g' ? '5 GHz' : b === '6g' ? '6 GHz' : String(b ?? ''));
			const aps = wireless.filter((s) => s.type === 'wifi-iface' && list(s.v.network).includes(GUEST));
			return {
				network,
				firewall,
				dhcp,
				iface: network.find((s) => s.type === 'interface' && s.name === GUEST),
				aps,
				radios: wireless.filter((s) => s.type === 'wifi-device').map((s) => ({ id: s.name, label: band(s.v.band) || s.name })),
				main: wireless.find((s) => s.type === 'wifi-iface' && s.v.mode === 'ap' && list(s.v.network).includes('lan'))
			};
		},
		30000
	);
	const g = $derived(cfg.data);
	const ssid = $derived(String(g?.aps[0]?.v.ssid ?? ''));

	let open = $state(false);
	let qr = $state(false);
	const fields = $derived<FormField[]>([
		{ key: 'ssid', label: 'Network name' },
		{ key: 'key', label: 'Password', type: 'password', hint: 'At least 8 characters. Easy to share, different from your main one.' },
		{ key: 'radios', label: 'Bands', type: 'multi', options: (g?.radios ?? []).map((r) => ({ value: r.id, label: r.label })) }
	]);

	async function create(v: Record<string, string | boolean>) {
		const name = String(v.ssid).trim();
		const key = String(v.key);
		const radios = String(v.radios).split(/\s+/).filter(Boolean);
		if (!name || new TextEncoder().encode(name).length > 32 || !validPassphrase(key) || !radios.length) {
			toast.error('A name up to 32 characters, a password of 8 to 63 plain letters, digits or symbols (no accents or emoji), and at least one band');
			throw new Error('invalid');
		}
		if (!g) return;
		const live = (await interfaces()).flatMap((n) => n.ipv4);
		let ops: GuestOp[];
		try {
			ops = guestPlan({ network: g.network, firewall: g.firewall, radios, ssid: name, key, live });
		} catch {
			toast.error('Every 192.168.x.0/24 network is taken here; add the guest network by hand on Interfaces.');
			throw new Error('no subnet');
		}
		await stage(async () => {
			for (const o of ops)
				if (o.op === 'add') await addSection(o.config, o.type, o.values, o.name);
				else if (o.op === 'set') await setOptions(o.config, o.name, o.values);
				else await deleteSection(o.config, o.name);
		}, 'Guest network staged. Press Apply: Wi-Fi restarts for a few seconds.');
	}
	async function remove() {
		if (!g) return;
		const have = (config: string, name: string) =>
			(config === 'network' ? g.network : config === 'firewall' ? g.firewall : config === 'dhcp' ? g.dhcp : g.aps).some((s) => s.name === name);
		await stage(async () => {
			for (const [config, name] of guestSections(g.radios.map((r) => r.id)))
				if (have(config, name)) await deleteSection(config, name);
			// A guest zone that existed before Nyx was reused, not added: just take the guest network out of it.
			for (const z of g.firewall.filter((s) => s.type === 'zone' && s.name !== 'guest_zone' && list(s.v.network).includes(GUEST)))
			{
				const rest = list(z.v.network).filter((n) => n !== GUEST);
				await (rest.length ? setOptions('firewall', z.name, { network: rest }) : deleteOption('firewall', z.name, 'network'));
			}
		}, 'Guest network removal staged. Press Apply.');
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Guest network</Card.Title>
		<Card.Description>
			A separate Wi-Fi for visitors: internet only, they cannot see your computers, printer or each other.
		</Card.Description>
		<Card.Action>
			{#if g?.iface}<Badge>On: {ssid || 'no Wi-Fi yet'}, {g.iface.v.ipaddr}</Badge>{:else}<Badge variant="outline">Off</Badge>{/if}
		</Card.Action>
	</Card.Header>
	<Card.Footer class="gap-2">
		{#if g?.iface}
			{#if ssid}<Button size="sm" variant="secondary" onclick={() => (qr = true)}>Show QR code</Button>{/if}
			<Button size="sm" variant="ghost" onclick={remove}>Remove</Button>
		{:else}
			<Button size="sm" disabled={!g} onclick={() => (open = true)}>Create guest network</Button>
		{/if}
	</Card.Footer>
</Card.Root>

<FormDialog
	bind:open
	title="Create guest network"
	{fields}
	initial={{ ssid: `${String(g?.main?.v.ssid ?? 'Home')} Guest`.slice(0, 32), key: '', radios: (g?.radios ?? []).map((r) => r.id).join(' ') }}
	onsave={create}
/>
<WifiQrDialog
	bind:open={qr}
	network={g?.aps[0] ? { ssid, encryption: String(g.aps[0].v.encryption ?? 'none'), key: String(g.aps[0].v.key ?? '') } : null}
/>
