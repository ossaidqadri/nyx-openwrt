<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { devName, netName } from '$lib/names.svelte';
	import { interfaces, routes, type StaticRoute, staticRoutes } from '$lib/network';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { tag } from '$lib/raw.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4, ipv4Cidr } from '$lib/validate';

	const r = poll('Routing', routes, 10000, ['net']);
	const configured = poll('Static routes', staticRoutes, SETTINGS_MS);
	const ifs = poll('Interfaces', interfaces, 60000);

	const fields = $derived<FormField[]>([
		{
			key: 'interface',
			label: 'Interface',
			type: 'select',
			options: (ifs.data ?? []).filter((i) => i.name !== 'loopback').map((i) => ({ value: i.name, label: netName(i.name) }))
		},
		{ key: 'target', label: 'Destination network', hint: 'For example 10.0.5.0/24, or a single address' },
		{ key: 'gateway', label: 'Gateway', hint: 'Next hop on that interface. Leave empty for a directly attached network' },
		{ key: 'metric', label: 'Metric', hint: 'Optional. Lower wins when routes overlap' }
	]);

	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	const del = pendingDelete();

	const openForm = (x?: StaticRoute) => {
		editId = x?.id ?? null;
		initial = {
			interface: x?.iface ?? ifs.data?.find((i) => i.name === 'lan')?.name ?? ifs.data?.[0]?.name ?? '',
			target: x?.target ?? '',
			gateway: x?.gateway ?? '',
			metric: x?.metric ?? ''
		};
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		const target = String(v.target).trim();
		const gateway = String(v.gateway).trim();
		const metric = String(v.metric).trim();
		if (!ipv4Cidr.test(target) || (gateway && !ipv4.test(gateway)) || (metric && !/^\d{1,5}$/.test(metric))) {
			toast.error('Check the destination, gateway and metric');
			throw new Error('invalid');
		}
		const [addr, prefix] = target.split('/');
		const set = { interface: String(v.interface), target: addr ?? target };
		await stage(async () => {
			const id = editId ?? (await addSection('network', 'route', set)).section;
			if (editId) await setOptions('network', id, set);
			// uci route takes a dotted netmask, so a /prefix is converted rather than stored as written.
			const mask = prefix === undefined ? '' : prefixToMask(Number(prefix));
			for (const [k, val] of [['netmask', mask], ['gateway', gateway], ['metric', metric]] as const) {
				if (val) await setOptions('network', id, { [k]: val });
				else if (editId) await deleteOption('network', id, k).catch(() => {});
			}
		});
	}
	const prefixToMask = (n: number) =>
		[0, 1, 2, 3].map((i) => 256 - 2 ** (8 - Math.min(8, Math.max(0, n - i * 8)))).join('.');
	const toggle = (x: StaticRoute) =>
		stage(() => setOptions('network', x.id, { disabled: x.on ? '1' : '0' })).catch(() => {});
	async function remove() {
		const id = del.id;
		if (id) await stage(() => deleteSection('network', id)).catch(() => {});
	}
</script>

<div class="grid gap-8">
	<div class="grid gap-2">
		<div class="flex items-center justify-between">
			<h2 class="text-sm font-medium">Static routes</h2>
			<Button size="sm" onclick={() => openForm()}>Add route</Button>
		</div>
		<DataTable
			rows={configured.data}
			empty="No static routes. Traffic uses the routes the router learns by itself."
			columns={[
				{ key: 'target', label: 'Destination', class: 'font-mono text-xs' },
				{ key: 'gateway', label: 'Gateway', class: 'font-mono text-xs' },
				{ key: 'iface', label: 'Interface' },
				{ key: 'metric', label: 'Metric' },
				{ key: 'id', label: '' }
			]}
		>
			{#snippet cell(row, key)}
				{#if key === 'id'}
					<span class="flex gap-1">
						<Button variant="ghost" size="sm" onclick={() => openForm(row)}>Edit</Button>
						<Button variant="ghost" size="sm" onclick={() => toggle(row)}>{row.on ? 'Disable' : 'Enable'}</Button>
						<Button variant="ghost" size="sm" onclick={() => del.ask(row.id)}>Delete</Button>
					</span>
				{:else if key === 'iface'}{netName(row.iface)}
				{:else}{row[key as keyof typeof row] || (key === 'gateway' ? 'Directly attached' : '')}{/if}
			{/snippet}
		</DataTable>
	</div>

	<div class="grid gap-2">
		<h2 class="text-sm font-medium">Active routes</h2>
		<DataTable
			rows={r.data?.map((x) => ({
				...x,
				target: ['0.0.0.0/0', '::/0'].includes(x.target) ? tag('Default route (internet)', x.target) : x.target,
				via: x.via === 'connected' ? 'Directly connected' : x.via,
				iface: devName(x.iface)
			}))}
			columns={[
				{ key: 'iface', label: 'Interface' },
				{ key: 'target', label: 'Destination', class: 'font-mono text-xs' },
				{ key: 'via', label: 'Via', class: 'font-mono text-xs' },
				{ key: 'source', label: 'Source address', class: 'font-mono text-xs' }
			]}
		/>
	</div>
</div>

<FormDialog bind:open title={editId ? 'Edit static route' : 'Add static route'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title="Delete this route?"
	description="The change is staged; nothing happens until you press Apply."
	action="Delete"
	onconfirm={remove}
/>
