<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { netName } from '$lib/names.svelte';
	import { firewall, type NatRule } from '$lib/network';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4Cidr as ipv4 } from '$lib/validate';

	const fw = poll('NAT rules', firewall, SETTINGS_MS);

	const port = /^\d{1,5}(-\d{1,5})?$/;
	const base: FormField[] = [
		{ key: 'name', label: 'Name' },
		{ key: 'src', label: 'Applies to traffic leaving through zone', type: 'select', options: [] },
		{
			key: 'proto',
			label: 'Protocol',
			type: 'select',
			options: ['all', 'tcp', 'udp', 'icmp'].map((v) => ({ value: v, label: v === 'all' ? 'Any' : v.toUpperCase() }))
		},
		{ key: 'src_ip', label: 'From address', hint: 'Optional, for example 192.168.1.0/24' },
		{ key: 'dest_ip', label: 'To address', hint: 'Optional' },
		{ key: 'dest_port', label: 'To port', hint: 'Optional, a port or a range like 8000-8100' },
		{
			key: 'target',
			label: 'Rewrite the source address as',
			type: 'select',
			options: [
				{ value: 'MASQUERADE', label: "The outgoing interface's address (masquerade)" },
				{ value: 'SNAT', label: 'A fixed address (SNAT)' },
				{ value: 'ACCEPT', label: 'Leave the address alone (no rewrite)' }
			]
		},
		{ key: 'snat_ip', label: 'Fixed address', hint: 'Needed for SNAT only' }
	];
	const fields = $derived(
		base.map((f) =>
			f.key === 'src' ? { ...f, options: (fw.data?.zones ?? []).map((z) => ({ value: z.name, label: netName(z.name) })) } : f
		)
	);

	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	const del = pendingDelete();
	const openForm = (r?: NatRule) => {
		editId = r?.id ?? null;
		initial = {
			name: r?.name ?? '',
			src: r?.src || fw.data?.zones.find((z) => z.masq)?.name || '',
			proto: r?.proto || 'all',
			src_ip: r?.srcIp ?? '',
			dest_ip: r?.destIp ?? '',
			dest_port: r?.destPort ?? '',
			target: r?.target || 'MASQUERADE',
			snat_ip: r?.snatIp ?? ''
		};
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		const bad =
			(v.src_ip && !ipv4.test(String(v.src_ip))) ||
			(v.dest_ip && !ipv4.test(String(v.dest_ip))) ||
			(v.dest_port && !port.test(String(v.dest_port))) ||
			(v.target === 'SNAT' && !ipv4.test(String(v.snat_ip)));
		if (bad || !String(v.src)) {
			toast.error('Check the addresses and ports');
			throw new Error('invalid');
		}
		const set = { name: String(v.name), src: String(v.src), target: String(v.target) };
		await stage(async () => {
			const id = editId ?? (await addSection('firewall', 'nat', set)).section;
			if (editId) await setOptions('firewall', id, set);
			for (const k of ['proto', 'src_ip', 'dest_ip', 'dest_port', 'snat_ip'] as const) {
				const val = String(v[k]).trim();
				if (val && !(k === 'proto' && val === 'all') && !(k === 'snat_ip' && v.target !== 'SNAT'))
					await setOptions('firewall', id, { [k]: val });
				else if (editId) await deleteOption('firewall', id, k).catch(() => {});
			}
		});
	}
	const toggle = (id: string, on: boolean) =>
		stage(() => setOptions('firewall', id, { enabled: on ? '0' : '1' })).catch(() => {});
	async function remove() {
		const id = del.id;
		if (id) await stage(() => deleteSection('firewall', id)).catch(() => {});
	}
</script>

<div class="grid gap-2">
	<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add NAT rule</Button></div>
	<DataTable
		rows={fw.data?.nat}
		empty="No NAT rules. Masquerading for a whole zone is set on the Firewall page."
		columns={[
			{ key: 'name', label: 'Rule', class: 'font-medium' },
			{ key: 'src', label: 'Leaving through' },
			{ key: 'proto', label: 'Protocol' },
			{ key: 'srcIp', label: 'From' },
			{ key: 'destIp', label: 'To' },
			{ key: 'target', label: 'Rewrite source as' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<span class="flex gap-1">
					<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
					<Button variant="ghost" size="sm" onclick={() => toggle(row.id, row.on)}>{row.on ? 'Disable' : 'Enable'}</Button>
					<Button variant="ghost" size="sm" onclick={() => del.ask(row.id)}>Delete</Button>
				</span>
			{:else if key === 'target'}{row.target === 'SNAT' ? `Fixed address ${row.snatIp}` : row.target === 'MASQUERADE' ? 'Outgoing interface address' : row.target === 'ACCEPT' ? 'Unchanged' : row.target}
			{:else if key === 'src'}{netName(String(row.src))}
			{:else}{row[key as keyof typeof row] || (key === 'srcIp' || key === 'destIp' ? 'Any' : '')}{/if}
		{/snippet}
	</DataTable>
</div>

<FormDialog bind:open title={editId ? 'Edit NAT rule' : 'Add NAT rule'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title="Delete this NAT rule?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={remove}
/>
