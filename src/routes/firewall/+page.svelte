<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { firewall } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteSection, setOptions } from '$lib/uci-write';

	const fw = poll('Firewall', firewall, 30000);

	const fields: FormField[] = [
		{ key: 'name', label: 'Name' },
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
	const port = /^\d{1,5}(-\d{1,5})?$/;
	const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	let del = $state<string | null>(null);
	let delOpen = $state(false);

	const openForm = (r?: { id: string; name: string; port: string; to: string }) => {
		const [ip = '', p = ''] = r?.to.split(':') ?? [];
		editId = r?.id ?? null;
		initial = { name: r?.name ?? '', proto: 'tcp udp', src_dport: r?.port ?? '', dest_ip: ip, dest_port: p };
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		if (!port.test(String(v.src_dport)) || !port.test(String(v.dest_port)) || !ipv4.test(String(v.dest_ip))) {
			toast.error('Check the ports and the internal address');
			throw new Error('invalid');
		}
		const values = {
			name: String(v.name),
			src: 'wan',
			dest: 'lan',
			target: 'DNAT',
			proto: String(v.proto).split(' '),
			src_dport: String(v.src_dport),
			dest_ip: String(v.dest_ip),
			dest_port: String(v.dest_port)
		};
		await stage(() => (editId ? setOptions('firewall', editId, values) : addSection('firewall', 'redirect', values)));
	}
	const toggle = (id: string, on: boolean) =>
		stage(() => setOptions('firewall', id, { enabled: on ? '0' : '1' })).catch(() => {});
	async function removeForward() {
		const id = del;
		if (id) await stage(() => deleteSection('firewall', id)).catch(() => {});
	}
</script>

<div class="grid gap-6">
	<KvCard
		title="Defaults"
		rows={fw.data && Object.entries(fw.data.defaults).map(([k, v]): [string, string] => [k, v])}
	/>
	<DataTable
		rows={fw.data?.zones.map((z) => ({ ...z, masq: z.masq ? 'yes' : '' }))}
		columns={[
			{ key: 'name', label: 'Zone', class: 'font-medium' },
			{ key: 'networks', label: 'Networks' },
			{ key: 'input', label: 'Input' },
			{ key: 'output', label: 'Output' },
			{ key: 'forward', label: 'Forward' },
			{ key: 'masq', label: 'NAT' }
		]}
	/>
	<DataTable
		rows={fw.data?.forwardings}
		empty="No forwardings."
		columns={[
			{ key: 'src', label: 'Forward from' },
			{ key: 'dest', label: 'to' }
		]}
	/>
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
				<Button variant="ghost" size="sm" onclick={() => toggle(row.id, row.on)}>{row.on ? 'Disable' : 'Enable'}</Button>
			{:else}{row[key as keyof typeof row]}{/if}
		{/snippet}
	</DataTable>
	<div class="grid gap-2">
		<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add port forward</Button></div>
		<DataTable
			rows={fw.data?.redirects}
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
						<Button variant="ghost" size="sm" onclick={() => ((del = row.id), (delOpen = true))}>Delete</Button>
					</span>
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
</div>

<FormDialog bind:open title={editId ? 'Edit port forward' : 'Add port forward'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={delOpen}
	title="Delete this port forward?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={removeForward}
/>
