<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import DmzCard from '$lib/components/dmz-card.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { DMZ, keepDmzLast } from '$lib/dmz';
	import { firewallDefault, policyLabel } from '$lib/labels';
	import { netName } from '$lib/names.svelte';
	import { firewall } from '$lib/network';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { raw, tag } from '$lib/raw.svelte';
	import { stage } from '$lib/stage';
	import { isOn, list, uci } from '$lib/uci';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4 } from '$lib/validate';

	const fw = poll('Firewall', firewall, SETTINGS_MS);

	const baseFields: FormField[] = [
		{ key: 'name', label: 'Name' },
		{ key: 'src', label: 'Source zone', type: 'select', options: [] },
		{ key: 'dest', label: 'Destination zone', type: 'select', options: [] },
		{
			key: 'proto',
			label: 'Protocol',
			type: 'select',
			options: [
				{ value: 'tcp udp', label: 'TCP and UDP' },
				{ value: 'tcp', label: 'TCP' },
				{ value: 'udp', label: 'UDP' }
			]
		},
		{ key: 'src_dport', label: 'External port', hint: 'A port or a range like 8000-8100' },
		{ key: 'dest_ip', label: 'Internal IPv4 address' },
		{ key: 'dest_port', label: 'Internal port' }
	];
	const zoneOptions = $derived((fw.data?.zones ?? []).map((z) => ({ value: z.name, label: netName(z.name) })));
	const fields = $derived(
		baseFields.map((f) => (f.key === 'src' || f.key === 'dest' ? { ...f, options: zoneOptions } : f))
	);
	const port = /^\d{1,5}(-\d{1,5})?$/;
	const policy = ['ACCEPT', 'REJECT', 'DROP'].map((v) => ({ value: v, label: v }));
	const zoneFields: FormField[] = [
		{ key: 'input', label: 'Input', type: 'select', options: policy },
		{ key: 'output', label: 'Output', type: 'select', options: policy },
		{ key: 'forward', label: 'Forward', type: 'select', options: policy },
		{ key: 'masq', label: 'IPv4 masquerading', type: 'switch' },
		{ key: 'mtu_fix', label: 'MSS clamping', type: 'switch' },
		{ key: 'network', label: 'Covered networks', type: 'multi', options: [] },
		{ key: 'to', label: 'Allow forward to zones', type: 'multi', options: [] }
	];
	let netOptions = $state<{ value: string; label: string }[]>([]);
	const zoneFieldsLive = $derived(
		zoneFields.map((f) =>
			f.key === 'network' ? { ...f, options: netOptions } : f.key === 'to' ? { ...f, options: zoneOptions.filter((o) => o.value !== zoneName) } : f
		)
	);
	let zoneOpen = $state(false);
	let zoneId = $state('');
	let zoneName = $state('');
	let zoneInitial = $state<Record<string, string | boolean>>({});
	async function editZone(z: { id: string; name: string }) {
		const [all, net] = await Promise.all([uci('firewall'), uci('network')]);
		const s = all.find((x) => x.name === z.id);
		zoneId = z.id;
		zoneName = z.name;
		netOptions = net.filter((n) => n.type === 'interface' && n.name !== 'loopback').map((n) => ({ value: n.name, label: netName(n.name) }));
		zoneInitial = {
			input: String(s?.v.input ?? 'REJECT'),
			output: String(s?.v.output ?? 'ACCEPT'),
			forward: String(s?.v.forward ?? 'REJECT'),
			masq: isOn(s?.v.masq),
			mtu_fix: isOn(s?.v.mtu_fix),
			network: list(s?.v.network).join(' '),
			to: all
				.filter((x) => x.type === 'forwarding' && x.v.src === z.name)
				.map((x) => String(x.v.dest))
				.join(' ')
		};
		zoneOpen = true;
	}
	const saveZone = (v: Record<string, string | boolean>) =>
		stage(async () => {
			await setOptions('firewall', zoneId, {
				input: String(v.input),
				output: String(v.output),
				forward: String(v.forward),
				masq: v.masq ? '1' : '0',
				mtu_fix: v.mtu_fix ? '1' : '0',
				network: String(v.network).split(/\s+/).filter(Boolean)
			});
			// Forwardings are their own sections: add the new ones, delete the unticked ones.
			const want = new Set(String(v.to).split(/\s+/).filter(Boolean));
			const have = (await uci('firewall')).filter((x) => x.type === 'forwarding' && x.v.src === zoneName);
			for (const f of have) {
				const dest = String(f.v.dest);
				if (want.has(dest)) want.delete(dest);
				else await deleteSection('firewall', f.name);
			}
			for (const dest of want) await addSection('firewall', 'forwarding', { src: zoneName, dest });
		});
	const action = ['ACCEPT', 'REJECT', 'DROP'].map((v) => ({ value: v, label: v }));
	const baseRuleFields: FormField[] = [
		{ key: 'name', label: 'Name' },
		{
			key: 'proto',
			label: 'Protocol',
			type: 'select',
			options: ['all', 'tcp', 'udp', 'icmp', 'tcp udp'].map((v) => ({ value: v, label: v }))
		},
		{ key: 'src', label: 'Source zone', type: 'select', options: [] },
		{ key: 'dest', label: 'Destination zone', type: 'select', options: [] },
		{ key: 'dest_port', label: 'Destination port', hint: 'Empty for any' },
		{ key: 'target', label: 'Action', type: 'select', options: action }
	];
	const ruleFields = $derived(
		baseRuleFields.map((f) =>
			f.key === 'src'
				? { ...f, options: [{ value: '', label: 'Router itself (traffic it sends)' }, { value: '*', label: 'Any zone' }, ...zoneOptions] }
				: f.key === 'dest'
					? { ...f, options: [{ value: '', label: 'Router itself, or anywhere if From is the router' }, { value: '*', label: 'Any zone' }, ...zoneOptions] }
					: f
		)
	);
	let ruleOpen = $state(false);
	let ruleId = $state<string | null>(null);
	let ruleInitial = $state<Record<string, string | boolean>>({});
	let ruleDel = $state<string | null>(null);
	let ruleDelOpen = $state(false);
	const askRuleDelete = (id: string) => {
		ruleDel = id;
		ruleDelOpen = true;
	};
	const openRule = (r?: { id: string; name: string; src: string; dest: string; proto: string; port: string; target: string }) => {
		ruleId = r?.id ?? null;
		ruleInitial = {
			name: r?.name ?? '',
			proto: r?.proto || 'tcp',
			src: r?.src ?? '',
			dest: r?.dest ?? '',
			dest_port: r?.port ?? '',
			target: r?.target || 'ACCEPT'
		};
		ruleOpen = true;
	};
	async function saveRule(v: Record<string, string | boolean>) {
		if (v.dest_port && !port.test(String(v.dest_port))) {
			toast.error('Check the destination port');
			throw new Error('invalid');
		}
		const set = { name: String(v.name), target: String(v.target), proto: String(v.proto).split(' ') };
		await stage(async () => {
			const id = ruleId ?? (await addSection('firewall', 'rule', set)).section;
			if (ruleId) await setOptions('firewall', id, set);
			for (const k of ['src', 'dest', 'dest_port'] as const) {
				const val = String(v[k]).trim();
				if (val) await setOptions('firewall', id, { [k]: val });
				else if (ruleId) await deleteOption('firewall', id, k).catch(() => {});
			}
		});
	}
	async function removeRule() {
		const id = ruleDel;
		if (id) await stage(() => deleteSection('firewall', id)).catch(() => {});
	}
	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	let del = $state<string | null>(null);
	let delOpen = $state(false);
	const askDelete = (id: string) => {
		del = id;
		delOpen = true;
	};

	const openForm = (r?: { id: string; name: string; src: string; dest: string; port: string; to: string }) => {
		const [ip = '', p = ''] = r?.to.split(':') ?? [];
		editId = r?.id ?? null;
		initial = { name: r?.name ?? '', src: r?.src ?? 'wan', dest: r?.dest || 'lan', proto: 'tcp udp', src_dport: r?.port ?? '', dest_ip: ip, dest_port: p };
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		if (!port.test(String(v.src_dport)) || !port.test(String(v.dest_port)) || !ipv4.test(String(v.dest_ip))) {
			toast.error('Check the ports and the internal address');
			throw new Error('invalid');
		}
		const values = {
			name: String(v.name),
			src: String(v.src),
			dest: String(v.dest),
			target: 'DNAT',
			proto: String(v.proto).split(' '),
			src_dport: String(v.src_dport),
			dest_ip: String(v.dest_ip),
			dest_port: String(v.dest_port)
		};
		await stage(async () => {
			if (editId) return setOptions('firewall', editId, values);
			await addSection('firewall', 'redirect', values);
			await keepDmzLast(await uci('firewall'));
		});
	}
	const toggle = (id: string, on: boolean) =>
		stage(() => setOptions('firewall', id, { enabled: on ? '0' : '1' })).catch(() => {});
	async function removeForward() {
		const id = del;
		if (id) await stage(() => deleteSection('firewall', id)).catch(() => {});
	}
	/** Display only: the raw row values feed the edit dialogs. */
	const shown = (key: string, v: string, row: object) =>
		key === 'src' || key === 'dest'
			? v === '*'
				? 'Any zone'
				: v
					? netName(v)
					: key === 'src' || ('src' in row && row.src)
						? 'Router itself'
						: 'Anywhere'
			: ['input', 'output', 'forward', 'target'].includes(key) ? policyLabel(v) : key === 'networks' ? v.split(/[\s,]+/).filter(Boolean).map(netName).join(', ') : v;
</script>

<div class="grid gap-6">
	<KvCard
		title="Firewall defaults"
		description="What happens to traffic no zone or rule mentions"
		rows={fw.data &&
			Object.entries(fw.data.defaults).flatMap(([k, v]): [string, string][] =>
				firewallDefault[k] ? [[tag(firewallDefault[k][0], k), firewallDefault[k][1](v)]] : raw.on ? [[k, v]] : []
			)}
	/>
	<DataTable
		rows={fw.data?.zones.map((z) => ({ ...z, label: netName(z.name), masq: z.masq ? 'yes' : '' }))}
		columns={[
			{ key: 'label', label: 'Zone', class: 'font-medium' },
			{ key: 'networks', label: 'Networks' },
			{ key: 'input', label: 'Traffic to the router' },
			{ key: 'output', label: 'Traffic from the router' },
			{ key: 'forward', label: 'Traffic through the router' },
			{ key: 'masq', label: 'Masquerading (NAT)' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<Button variant="ghost" size="sm" onclick={() => editZone(row)}>Edit</Button>
			{:else}{shown(key, String(row[key as keyof typeof row]), row)}{/if}
		{/snippet}
	</DataTable>
	<DataTable
		rows={fw.data?.forwardings.map((f) => ({ ...f, src: netName(f.src), dest: netName(f.dest) }))}
		empty="No forwardings."
		columns={[
			{ key: 'src', label: 'Traffic from zone' },
			{ key: 'dest', label: 'may go to zone' }
		]}
	/>
	<div class="flex justify-end"><Button size="sm" onclick={() => openRule()}>Add rule</Button></div>
	<DataTable
		rows={fw.data?.rules}
		empty="No rules."
		columns={[
			{ key: 'name', label: 'Rule', class: 'font-medium' },
			{ key: 'src', label: 'From' },
			{ key: 'dest', label: 'To' },
			{ key: 'proto', label: 'Protocol' },
			{ key: 'port', label: 'Port' },
			{ key: 'target', label: 'Action' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<span class="flex gap-1">
					<Button variant="ghost" size="sm" onclick={() => openRule(row)}>Edit</Button>
					<Button variant="ghost" size="sm" onclick={() => toggle(row.id, row.on)}>{row.on ? 'Disable' : 'Enable'}</Button>
					<Button variant="ghost" size="sm" onclick={() => askRuleDelete(row.id)}>Delete</Button>
				</span>
			{:else}{shown(key, String(row[key as keyof typeof row]), row)}{/if}
		{/snippet}
	</DataTable>
	<div class="grid gap-2">
		<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add port forward</Button></div>
		<DataTable
			rows={fw.data?.redirects.filter((r) => r.id !== DMZ)}
			empty="No port forwards."
			columns={[
				{ key: 'name', label: 'Port forward', class: 'font-medium' },
				{ key: 'src', label: 'Zone' },
				{ key: 'port', label: 'External port' },
				{ key: 'to', label: 'Internal address' },
				{ key: 'id', label: '' }
			]}
		>
			{#snippet cell(row, key)}
				{#if key === 'id'}
					<span class="flex gap-1">
						<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
						<Button variant="ghost" size="sm" onclick={() => toggle(row.id, row.on)}>{row.on ? 'Disable' : 'Enable'}</Button>
						<Button variant="ghost" size="sm" onclick={() => askDelete(row.id)}>Delete</Button>
					</span>
				{:else if key === 'src'}{netName(String(row.src))}
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
	<DmzCard />
</div>

<FormDialog bind:open title={editId ? 'Edit port forward' : 'Add port forward'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={delOpen}
	title="Delete this port forward?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={removeForward}
/>

<FormDialog bind:open={zoneOpen} title={`Edit zone ${zoneName}`} fields={zoneFieldsLive} initial={zoneInitial} onsave={saveZone} />

<FormDialog bind:open={ruleOpen} title={ruleId ? 'Edit rule' : 'Add rule'} fields={ruleFields} initial={ruleInitial} onsave={saveRule} />
<Confirm
	bind:open={ruleDelOpen}
	title="Delete this rule?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={removeRule}
/>
