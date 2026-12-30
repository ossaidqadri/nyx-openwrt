<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { bytes, duration } from '$lib/format';
	import { protocolLabel } from '$lib/labels';
	import { devName, names, netName } from '$lib/names.svelte';
	import { firewall, interfaces, type NetIface } from '$lib/network';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { list, uci } from '$lib/uci';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4Cidr } from '$lib/validate';

	const ifs = poll('Interfaces', interfaces, 5000, ['net']);
	const fw = poll('Firewall zones', firewall, 60000);

	/** The interface that holds the default route or the address this page was loaded from: a wrong edit here cuts the connection. */
	const critical = (i: NetIface) =>
		Boolean(i.gateway) || i.ipv4.some((a) => a.split('/')[0] === location.hostname);
	const warning =
		'This interface carries your connection or the internet. If the router stops answering after Apply, the change is rolled back automatically.';

	// uci options that belong to one protocol; switching protocol removes the other protocols' leftovers.
	const protoKeys: Record<string, string[]> = {
		static: ['ipaddr', 'netmask', 'gateway', 'dns'],
		dhcp: ['hostname'],
		pppoe: ['username', 'password'],
		none: []
	};
	const allProtoKeys = [...new Set(Object.values(protoKeys).flat())];

	const baseFields: FormField[] = [
		{
			key: 'proto',
			label: 'Protocol',
			type: 'select',
			options: ['static', 'dhcp', 'pppoe', 'none'].map((v) => ({ value: v, label: protocolLabel(v) }))
		},
		{ key: 'device', label: 'Device', hint: 'For example eth0.2, br-lan or a Wi-Fi interface' },
		{ key: 'auto', label: 'Start at boot', type: 'switch' },
		{ key: 'ipaddr', label: 'IPv4 address', hint: 'Static only. Address or address/prefix, for example 192.168.1.1/24' },
		{ key: 'netmask', label: 'IPv4 netmask', hint: 'Static only. Leave empty when the address has a /prefix' },
		{ key: 'gateway', label: 'IPv4 gateway', hint: 'Static only' },
		{ key: 'dns', label: 'DNS servers', hint: 'Static only. Separated by spaces' },
		{ key: 'hostname', label: 'Hostname to send', hint: 'DHCP only' },
		{ key: 'username', label: 'PAP/CHAP username', hint: 'PPPoE only' },
		{ key: 'password', label: 'PAP/CHAP password', type: 'password', hint: 'PPPoE only' }
	];

	let open = $state(false);
	let target = $state<NetIface | null>(null); // null while adding
	let name = $state('');
	let initial = $state<Record<string, string | boolean>>({});
	const zoneField = $derived<FormField[]>(
		target
			? []
			: [
					{ key: 'name', label: 'Name', hint: 'Lowercase letters, digits and underscores, for example guest' },
					{
						key: 'zone',
						label: 'Firewall zone',
						type: 'select',
						options: [{ value: '', label: 'None' }, ...(fw.data?.zones ?? []).map((z) => ({ value: z.name, label: netName(z.name) }))]
					}
				]
	);
	const fields = $derived<FormField[]>(
		target && critical(target)
			? baseFields.map((f) => (f.key === 'proto' ? { ...f, hint: warning } : f))
			: [...zoneField, ...baseFields]
	);

	async function edit(i: NetIface) {
		const s = (await uci('network')).find((x) => x.name === i.name);
		if (!s) return toast.error('Could not read this interface');
		initial = {
			proto: String(s.v.proto ?? 'none'),
			device: String(s.v.device ?? ''),
			auto: s.v.auto !== '0',
			...Object.fromEntries(allProtoKeys.map((k) => [k, list(s.v[k]).join(' ')]))
		};
		target = i;
		name = i.name;
		open = true;
	}
	function add() {
		target = null;
		name = '';
		initial = { name: '', zone: '', proto: 'dhcp', device: '', auto: true };
		open = true;
	}
	async function save(v: Record<string, string | boolean>) {
		const id = target ? name : String(v.name).trim();
		const proto = String(v.proto);
		const addr = String(v.ipaddr ?? '').trim();
		if (!target && (!/^[a-z][a-z0-9_]{0,14}$/.test(id) || ifs.data?.some((i) => i.name === id))) {
			toast.error('Pick an unused name: lowercase letters, digits and underscores');
			throw new Error('invalid');
		}
		if (proto === 'static' && !ipv4Cidr.test(addr)) {
			toast.error('Enter a valid IPv4 address');
			throw new Error('invalid');
		}
		await stage(async () => {
			const common = { proto, auto: v.auto ? '1' : '0' };
			if (target) await setOptions('network', id, common);
			else await addSection('network', 'interface', common, id);
			const dev = String(v.device).trim();
			if (dev) await setOptions('network', id, { device: dev });
			else if (target) await deleteOption('network', id, 'device').catch(() => {});
			for (const k of allProtoKeys) {
				const val = String(v[k] ?? '').trim();
				if ((protoKeys[proto] ?? []).includes(k) && val)
					await setOptions('network', id, { [k]: k === 'dns' ? val.split(/\s+/) : val });
				else if (target) await deleteOption('network', id, k).catch(() => {});
			}
			const zone = String(v.zone ?? '');
			const z = fw.data?.zones.find((x) => x.name === zone);
			if (!target && z) {
				const nets = z.networks ? z.networks.split(', ') : [];
				await setOptions('firewall', z.id, { network: [...nets, id] });
			}
		});
	}

	const del = pendingDelete();
	const delIface = $derived(ifs.data?.find((i) => i.name === del.id));
	async function remove() {
		const id = del.id;
		if (!id) return;
		await stage(async () => {
			await deleteSection('network', id);
			// A zone that still lists a deleted network makes fw4 refuse to load.
			for (const z of fw.data?.zones ?? []) {
				const nets = z.networks ? z.networks.split(', ') : [];
				if (nets.includes(id)) await setOptions('firewall', z.id, { network: nets.filter((n) => n !== id) });
			}
		}).catch(() => {});
	}
</script>

<div class="mb-4 flex justify-end"><Button size="sm" onclick={add}>Add interface</Button></div>
<div class="grid gap-4 md:grid-cols-2">
	{#if !ifs.data}
		<Skeleton class="h-48" /><Skeleton class="h-48" />
	{:else}
		{#each ifs.data as i (i.name)}
			<div class="grid gap-2">
				<KvCard
					title={netName(i.name)}
					description={`${i.gateway ? 'Internet side · ' : ''}${protocolLabel(i.proto)} ${i.device ? (names.dev[i.device] === names.net[i.name] ? '' : ` on ${devName(i.device)}`) : ' on no device'}`}
					rows={[
						['Status', i.up ? `Up for ${duration(i.uptime ?? 0)}` : 'Down'],
						['IPv4', i.ipv4.join(', ') || 'none'],
						['IPv6', i.ipv6.join(', ') || 'none'],
						['Gateway', i.gateway ?? 'none'],
						['DNS servers', i.dns.join(', ') || 'none'],
						['Received', bytes(i.rx) || 'none'],
						['Sent', bytes(i.tx) || 'none']
					]}
				/>
				<div class="flex gap-2">
						<Button variant="outline" size="sm" onclick={() => edit(i)}>Edit</Button>
						{#if i.name !== 'loopback'}<Button variant="ghost" size="sm" onclick={() => del.ask(i.name)}>Delete</Button>{/if}
					</div>
			</div>
		{/each}
	{/if}
</div>

<FormDialog bind:open title={target ? `Edit ${target.name}` : 'Add interface'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title={`Delete ${del.id ?? 'this interface'}?`}
	description={delIface && critical(delIface) ? warning : 'It is also removed from its firewall zone. Staged until you press Apply.'}
	action="Delete"
	onconfirm={remove}
/>
