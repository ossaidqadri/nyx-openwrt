<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { ofType, uci } from '$lib/uci';
	import { addSection, deleteSection, setOptions } from '$lib/uci-write';

	type Vlan = { id: string; device: string; vlan: string; ports: string; description: string };
	const vlans = poll(
		'Switch VLANs',
		async (): Promise<Vlan[]> =>
			ofType(await uci('network'), 'switch_vlan').map((s) => ({
				id: s.name,
				device: String(s.v.device ?? ''),
				vlan: String(s.v.vlan ?? ''),
				ports: String(s.v.ports ?? ''),
				description: String(s.v.description ?? '')
			})),
		SETTINGS_MS
	);

	const fields: FormField[] = [
		{ key: 'vlan', label: 'VLAN ID', hint: '1 to 4094; the interface is eth0.<id>' },
		{
			key: 'ports',
			label: 'Ports',
			hint: 'Switch port numbers separated by spaces; add t for tagged. The CPU port is tagged, for example "2 3 4 5 0t"'
		},
		{ key: 'description', label: 'Description (optional)' }
	];
	const portsOk = /^\d+t?( \d+t?)*$/;

	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	const del = pendingDelete();
	const openForm = (r?: Vlan) => {
		editId = r?.id ?? null;
		initial = { vlan: r?.vlan ?? '', ports: r?.ports ?? '', description: r?.description ?? '' };
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		const vlan = Number(v.vlan);
		const ports = String(v.ports).trim().replace(/\s+/g, ' ');
		const dup = vlans.data?.some((x) => Number(x.vlan) === vlan && x.id !== editId);
		if (!Number.isInteger(vlan) || vlan < 1 || vlan > 4094 || !portsOk.test(ports) || dup) {
			toast.error(dup ? 'That VLAN ID already exists' : 'Check the VLAN ID and the ports, for example 2 3 4 5 0t');
			throw new Error('invalid');
		}
		const nums = ports.split(' ').map((p) => p.replace('t', ''));
		if (new Set(nums).size !== nums.length) {
			toast.error('A port is listed twice');
			throw new Error('invalid');
		}
		const clash = vlans.data?.find(
			(x) => x.id !== editId && x.ports.split(' ').some((p) => !p.endsWith('t') && ports.split(' ').includes(p))
		);
		if (clash) {
			toast.error(`An untagged port is already in VLAN ${clash.vlan}`);
			throw new Error('invalid');
		}
		const values = { vlan: String(vlan), ports, description: String(v.description).trim() };
		await stage(async () => {
			if (editId) await setOptions('network', editId, values);
			else await addSection('network', 'switch_vlan', { device: vlans.data?.[0]?.device || 'switch0', ...values });
		});
	}
	async function remove() {
		const id = del.id;
		if (id) await stage(() => deleteSection('network', id)).catch(() => {});
	}
</script>

<div class="grid gap-2">
	<p class="text-sm text-muted-foreground">
		The built-in switch groups ports into VLANs. A wrong port list can cut the WAN or LAN off: changes are staged and the router rolls back an unconfirmed Apply.
	</p>
	<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add VLAN</Button></div>
	<DataTable
		rows={vlans.data}
		empty="This router has no switch VLANs."
		columns={[
			{ key: 'vlan', label: 'VLAN', class: 'font-medium' },
			{ key: 'ports', label: 'Ports', class: 'font-mono text-xs' },
			{ key: 'description', label: 'Description' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<span class="flex gap-1">
					<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
					<Button variant="ghost" size="sm" onclick={() => del.ask(row.id)}>Delete</Button>
				</span>
			{:else}{row[key as keyof typeof row]}{/if}
		{/snippet}
	</DataTable>
</div>

<FormDialog bind:open title={editId ? 'Edit VLAN' : 'Add VLAN'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title="Delete this VLAN?"
	description="Ports in it lose their connection. The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={remove}
/>
