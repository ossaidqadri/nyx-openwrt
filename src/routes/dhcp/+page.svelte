<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { dnsmasqOption } from '$lib/labels';
	import { netName } from '$lib/names.svelte';
	import { dhcpConfig } from '$lib/network';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { raw, tag } from '$lib/raw.svelte';
	import { stage } from '$lib/stage';
	import { isOn, list, uci } from '$lib/uci';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4 } from '$lib/validate';

	const d = poll('DHCP', dhcpConfig, SETTINGS_MS);

	const fields: FormField[] = [
		{ key: 'name', label: 'Hostname' },
		{ key: 'mac', label: 'MAC address', hint: 'aa:bb:cc:dd:ee:ff' },
		{ key: 'ip', label: 'IPv4 address' },
		{ key: 'leasetime', label: 'Lease time', hint: 'Optional, for example 12h, 3d or infinite' },
		{
			key: 'ap',
			label: 'This is an access point',
			type: 'switch',
			hint: 'A Wi-Fi access point or extender plugged into this router. The network map draws it with the devices seen on its port.'
		}
	];
	const mac = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i;
	const dnsFields: FormField[] = [
		{ key: 'domain', label: 'Local domain' },
		{ key: 'server', label: 'DNS forwardings', hint: 'Separated by spaces, for example 1.1.1.1 /example.lan/10.0.0.1' },
		{ key: 'cachesize', label: 'DNS cache size' },
		{ key: 'domainneeded', label: 'Never forward plain names', type: 'switch' },
		{ key: 'boguspriv', label: 'Never forward reverse lookups of private ranges', type: 'switch' },
		{ key: 'rebind_protection', label: 'Rebind protection', type: 'switch' },
		{ key: 'authoritative', label: 'Authoritative DHCP server', type: 'switch' },
		{ key: 'filter_aaaa', label: 'Filter IPv6 (AAAA) answers', type: 'switch' }
	];
	const dnsSwitches = ['domainneeded', 'boguspriv', 'rebind_protection', 'authoritative', 'filter_aaaa'];
	let dnsOpen = $state(false);
	let dnsId = $state('');
	let dnsInitial = $state<Record<string, string | boolean>>({});
	async function editDns() {
		const s = (await uci('dhcp')).find((x) => x.type === 'dnsmasq');
		if (!s) return toast.error('No dnsmasq section found');
		dnsId = s.name;
		dnsInitial = {
			domain: String(s.v.domain ?? ''),
			server: list(s.v.server).join(' '),
			cachesize: String(s.v.cachesize ?? ''),
			...Object.fromEntries(dnsSwitches.map((k) => [k, isOn(s.v[k])]))
		};
		dnsOpen = true;
	}
	const saveDns = (v: Record<string, string | boolean>) =>
		stage(async () => {
			await setOptions('dhcp', dnsId, Object.fromEntries(dnsSwitches.map((k) => [k, v[k] ? '1' : '0'])));
			for (const k of ['domain', 'cachesize'] as const) {
				const val = String(v[k]).trim();
				if (val) await setOptions('dhcp', dnsId, { [k]: val });
				else await deleteOption('dhcp', dnsId, k).catch(() => {});
			}
			const servers = String(v.server).trim().split(/\s+/).filter(Boolean);
			if (servers.length) await setOptions('dhcp', dnsId, { server: servers });
			else await deleteOption('dhcp', dnsId, 'server').catch(() => {});
		});
	const poolFields: FormField[] = [
		{ key: 'start', label: 'Starting host number', hint: 'First address handed out, counted from the network address (100 on 192.168.1.0 is 192.168.1.100)' },
		{ key: 'limit', label: 'Number of addresses' },
		{ key: 'leasetime', label: 'Lease time', hint: 'For example 12h, 7d' },
		{ key: 'ignore', label: 'Turn DHCP off on this network', type: 'switch' }
	];
	let poolOpen = $state(false);
	let poolId = $state('');
	let poolInitial = $state<Record<string, string | boolean>>({});
	const openPool = (name: string) => {
		const p = d.data?.pools.find((x) => x.name === name);
		if (!p) return;
		poolId = name;
		poolInitial = { start: p.start, limit: p.limit, leasetime: p.leasetime, ignore: p.ignore };
		poolOpen = true;
	};
	async function savePool(v: Record<string, string | boolean>) {
		const bad = ['start', 'limit'].some((k) => !/^\d{1,5}$/.test(String(v[k]).trim()) && String(v[k]).trim() !== '');
		if (bad || !/^(\d+[smhdw]?|infinite)?$/.test(String(v.leasetime).trim())) {
			toast.error('Check the numbers and lease time');
			throw new Error('invalid');
		}
		await stage(async () => {
			await setOptions('dhcp', poolId, { ignore: v.ignore ? '1' : '0' });
			for (const k of ['start', 'limit', 'leasetime'] as const) {
				const val = String(v[k]).trim();
				if (val) await setOptions('dhcp', poolId, { [k]: val });
				else await deleteOption('dhcp', poolId, k).catch(() => {});
			}
		});
	}
	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	const del = pendingDelete();

	const openForm = (row?: { id: string; name: string; mac: string; ip: string; leasetime?: string; ap?: boolean }) => {
		editId = row?.id ?? null;
		initial = { name: row?.name ?? '', mac: row?.mac ?? '', ip: row?.ip ?? '', leasetime: row?.leasetime ?? '', ap: row?.ap ?? false };
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		if (!mac.test(String(v.mac)) || !ipv4.test(String(v.ip))) {
			const { toast } = await import('svelte-sonner');
			toast.error('Enter a valid MAC and IPv4 address');
			throw new Error('invalid');
		}
		const values = {
			name: String(v.name),
			mac: String(v.mac).toLowerCase(),
			ip: String(v.ip),
			...(v.leasetime ? { leasetime: String(v.leasetime) } : {}),
			// dnsmasq ignores options it doesn't know, so the access point marker rides on the lease itself.
			...(v.ap ? { nyx_ap: '1' } : {})
		};
		await stage(async () => {
			if (!editId) return void (await addSection('dhcp', 'host', values));
			await setOptions('dhcp', editId, values);
			if (!v.ap) await deleteOption('dhcp', editId, 'nyx_ap').catch(() => {});
		});
	}

	async function removeLease() {
		const id = del.id;
		if (id) await stage(() => deleteSection('dhcp', id)).catch(() => {});
	}
</script>

<div class="grid gap-6">
	<DataTable
		rows={d.data?.pools.map((p) => ({
			...p,
			label: netName(p.name),
			ignore: p.ignore ? 'DHCP off' : 'DHCP on',
		}))}
		columns={[
			{ key: 'label', label: 'Network', class: 'font-medium' },
			{ key: 'ignore', label: 'State' },
			{ key: 'start', label: 'Starting host number' },
			{ key: 'limit', label: 'Addresses' },
			{ key: 'leasetime', label: 'Lease time' },
			{ key: 'edit', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'edit'}
				<Button variant="ghost" size="sm" onclick={() => openPool(row.name)}>Edit</Button>
			{:else}{row[key as keyof typeof row]}{/if}
		{/snippet}
	</DataTable>
	<div class="grid gap-2">
		<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add static lease</Button></div>
		<DataTable
			rows={d.data?.statics}
			empty="No static leases."
			columns={[
				{ key: 'name', label: 'Static lease', class: 'font-medium' },
				{ key: 'ip', label: 'IP' },
				{ key: 'mac', label: 'MAC', class: 'font-mono text-xs' },
				{ key: 'id', label: '' }
			]}
		>
			{#snippet cell(row, key)}
				{#if key === 'id'}
					<span class="flex gap-1">
						<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
						<Button variant="ghost" size="sm" onclick={() => del.ask(row.id)}>Delete</Button>
					</span>
				{:else if key === 'name'}
					{row.name}{#if row.ap}<Badge variant="outline" class="ml-2">Access point</Badge>{/if}
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
	<div class="grid gap-2">
		<KvCard
			title="DNS and DHCP server"
			description="dnsmasq"
			rows={d.data?.dnsmasq.flatMap(([k, v]): [string, string][] =>
				k === 'server' ? [['DNS forwardings', v]] : dnsmasqOption[k] ? [[tag(dnsmasqOption[k][0], k), dnsmasqOption[k][1](v)]] : raw.on ? [[k, v]] : []
			)}
		/>
		<div><Button variant="outline" size="sm" onclick={editDns}>Edit DNS settings</Button></div>
	</div>
</div>

<FormDialog bind:open={poolOpen} title={`DHCP on ${poolId}`} fields={poolFields} initial={poolInitial} onsave={savePool} />
<FormDialog bind:open title={editId ? 'Edit static lease' : 'Add static lease'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title="Delete this static lease?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={removeLease}
/>
<FormDialog bind:open={dnsOpen} title="DNS settings" fields={dnsFields} initial={dnsInitial} onsave={saveDns} />
