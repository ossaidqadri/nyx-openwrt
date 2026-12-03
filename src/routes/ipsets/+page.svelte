<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { type IpSet, ipsets } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';

	const sets = poll('IP sets', ipsets, 30000);

	const fields: FormField[] = [
		{ key: 'name', label: 'Name', hint: 'Letters, digits and underscores; rules refer to the set by this name' },
		{
			key: 'family',
			label: 'Address family',
			type: 'select',
			options: [
				{ value: 'ipv4', label: 'IPv4' },
				{ value: 'ipv6', label: 'IPv6' }
			]
		},
		{ key: 'match', label: 'Matches', hint: 'For example src_ip, dest_ip, dest_port, src_net' },
		{ key: 'entry', label: 'Entries', type: 'textarea', hint: 'One per line or separated by spaces' }
	];
	const name = /^[A-Za-z][A-Za-z0-9_]*$/;
	const match = /^(src|dest)_(ip|port|net|mac)(\s+(src|dest)_(ip|port|net|mac))*$/;

	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	let del = $state<string | null>(null);
	let delOpen = $state(false);
	const openForm = (r?: IpSet) => {
		editId = r?.id ?? null;
		initial = {
			name: r?.name ?? '',
			family: r?.family || 'ipv4',
			match: r?.match ?? 'src_ip',
			entry: r?.entries.split(' ').join('\n') ?? ''
		};
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		if (!name.test(String(v.name)) || !match.test(String(v.match).trim())) {
			toast.error('Check the name and the match, for example src_ip');
			throw new Error('invalid');
		}
		const set = { name: String(v.name), family: String(v.family), match: String(v.match).trim().split(/\s+/) };
		const entries = String(v.entry).split(/\s+/).filter(Boolean);
		await stage(async () => {
			const id = editId ?? (await addSection('firewall', 'ipset', set)).section;
			if (editId) await setOptions('firewall', id, set);
			if (entries.length) await setOptions('firewall', id, { entry: entries });
			else if (editId) await deleteOption('firewall', id, 'entry').catch(() => {});
		});
	}
	const askDelete = (id: string) => {
		del = id;
		delOpen = true;
	};
	async function remove() {
		const id = del;
		if (id) await stage(() => deleteSection('firewall', id)).catch(() => {});
	}
</script>

<div class="grid gap-2">
	<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add IP set</Button></div>
	<DataTable
		rows={sets.data}
		empty="No IP sets."
		columns={[
			{ key: 'name', label: 'Set', class: 'font-medium' },
			{ key: 'family', label: 'Family' },
			{ key: 'match', label: 'Matches' },
			{ key: 'entries', label: 'Entries', class: 'font-mono text-xs' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<span class="flex gap-1">
					<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
					<Button variant="ghost" size="sm" onclick={() => askDelete(row.id)}>Delete</Button>
				</span>
			{:else}{row[key as keyof typeof row]}{/if}
		{/snippet}
	</DataTable>
</div>

<FormDialog bind:open title={editId ? 'Edit IP set' : 'Add IP set'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={delOpen}
	title="Delete this IP set?"
	description="Rules that refer to it stop matching. The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={remove}
/>
