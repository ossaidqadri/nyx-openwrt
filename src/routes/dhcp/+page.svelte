<script lang="ts">
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { dhcpConfig } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteSection, setOptions } from '$lib/uci-write';

	const d = poll('DHCP', dhcpConfig, 30000);

	const fields: FormField[] = [
		{ key: 'name', label: 'Hostname' },
		{ key: 'mac', label: 'MAC address', hint: 'aa:bb:cc:dd:ee:ff' },
		{ key: 'ip', label: 'IPv4 address' },
		{ key: 'leasetime', label: 'Lease time', hint: 'Optional, for example 12h, 3d or infinite' }
	];
	const mac = /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i;
	const ipv4 = /^(\d{1,3}\.){3}\d{1,3}$/;
	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	let del = $state<string | null>(null);
	let delOpen = $state(false);

	const openForm = (row?: { id: string; name: string; mac: string; ip: string; leasetime?: string }) => {
		editId = row?.id ?? null;
		initial = { name: row?.name ?? '', mac: row?.mac ?? '', ip: row?.ip ?? '', leasetime: row?.leasetime ?? '' };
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
			...(v.leasetime ? { leasetime: String(v.leasetime) } : {})
		};
		await stage(() =>
			editId ? setOptions('dhcp', editId, values) : addSection('dhcp', 'host', values)
		);
	}

	async function removeLease() {
		const id = del;
		if (id) await stage(() => deleteSection('dhcp', id)).catch(() => {});
	}
</script>

<div class="grid gap-6">
	<DataTable
		rows={d.data?.pools.map((p) => ({ ...p, ignore: p.ignore ? 'DHCP off' : 'DHCP on' }))}
		columns={[
			{ key: 'name', label: 'Pool', class: 'font-medium' },
			{ key: 'ignore', label: 'State' },
			{ key: 'start', label: 'First address' },
			{ key: 'limit', label: 'Size' },
			{ key: 'leasetime', label: 'Lease time' }
		]}
	/>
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
						<Button variant="ghost" size="sm" onclick={() => ((del = row.id), (delOpen = true))}>Delete</Button>
					</span>
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
	<KvCard title="dnsmasq" description="DNS and DHCP server options" rows={d.data?.dnsmasq} />
</div>

<FormDialog bind:open title={editId ? 'Edit static lease' : 'Add static lease'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={delOpen}
	title="Delete this static lease?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={removeLease}
/>
