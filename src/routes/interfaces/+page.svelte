<script lang="ts">
	import { toast } from 'svelte-sonner';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { bytes, duration } from '$lib/format';
	import { protocolLabel } from '$lib/labels';
	import { firewall, interfaces, type NetIface } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { list, uci } from '$lib/uci';
	import { deleteOption, setOptions } from '$lib/uci-write';

	const ifs = poll('Interfaces', interfaces, 5000);
	const fw = poll('Firewall zones', firewall, 60000);
	/** Networks in a masquerading (NAT) zone face the internet; read from the firewall, never from names. */
	const internetSide = $derived(
		new Set(fw.data?.zones.filter((z) => z.masq).flatMap((z) => z.networks.split(', ')))
	);

	// Which uci options each protocol exposes. Switching protocol is left to LuCI: it is the
	// edit most likely to cut the connection, and the fields differ per protocol.
	const protoFields: Record<string, FormField[]> = {
		static: [
			{ key: 'ipaddr', label: 'IPv4 address', hint: 'Address or address/prefix, for example 192.168.1.1/24' },
			{ key: 'netmask', label: 'IPv4 netmask', hint: 'Leave empty when the address has a /prefix' },
			{ key: 'gateway', label: 'IPv4 gateway' },
			{ key: 'dns', label: 'DNS servers', hint: 'Separated by spaces' }
		],
		dhcp: [{ key: 'hostname', label: 'Hostname to send' }],
		pppoe: [
			{ key: 'username', label: 'PAP/CHAP username' },
			{ key: 'password', label: 'PAP/CHAP password', type: 'password' }
		]
	};
	const ipv4 = /^(\d{1,3}\.){3}\d{1,3}(\/\d{1,2})?$/;

	let open = $state(false);
	let target = $state<NetIface | null>(null);
	let fields = $state<FormField[]>([]);
	let initial = $state<Record<string, string | boolean>>({});

	async function edit(i: NetIface) {
		const s = (await uci('network')).find((x) => x.name === i.name);
		fields = protoFields[i.proto] ?? [];
		if (!s || !fields.length) return toast.info(`Editing ${i.proto} interfaces is not supported here. Use LuCI.`);
		initial = Object.fromEntries(fields.map((f) => [f.key, list(s.v[f.key]).join(' ')]));
		target = i;
		open = true;
	}
	async function save(v: Record<string, string | boolean>) {
		if (!target) return;
		const name = target.name;
		const addr = String(v.ipaddr ?? '');
		if (target.proto === 'static' && !ipv4.test(addr)) {
			toast.error('Enter a valid IPv4 address');
			throw new Error('invalid');
		}
		await stage(async () => {
			for (const f of fields) {
				const val = String(v[f.key] ?? '').trim();
				if (!val) await deleteOption('network', name, f.key).catch(() => {});
				else await setOptions('network', name, { [f.key]: f.key === 'dns' ? val.split(/\s+/) : val });
			}
		});
	}
</script>

<div class="grid gap-4 md:grid-cols-2">
	{#if !ifs.data}
		<Skeleton class="h-48" /><Skeleton class="h-48" />
	{:else}
		{#each ifs.data as i (i.name)}
			<div class="grid gap-2">
				<KvCard
					title={i.name}
					description={`${internetSide.has(i.name) ? 'Internet side · ' : ''}${protocolLabel(i.proto)} on ${i.device ?? 'no device'}`}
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
				<div><Button variant="outline" size="sm" onclick={() => edit(i)}>Edit</Button></div>
			</div>
		{/each}
	{/if}
</div>

<FormDialog bind:open title={`Edit ${target?.name ?? ''}`} {fields} {initial} onsave={save} />
