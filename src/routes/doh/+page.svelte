<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { doh } from '$lib/network';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { addSection, deleteOption, deleteSection, setOptions } from '$lib/uci-write';

	const d = poll('HTTPS DNS proxy', doh, 15000);
	const del = pendingDelete();

	const presets = [
		{ value: '', label: 'Custom address below' },
		{ value: 'https://security.cloudflare-dns.com/dns-query', label: 'Cloudflare (blocks malware)' },
		{ value: 'https://cloudflare-dns.com/dns-query', label: 'Cloudflare' },
		{ value: 'https://dns.quad9.net/dns-query', label: 'Quad9' },
		{ value: 'https://dns.google/dns-query', label: 'Google' }
	];
	const fields: FormField[] = [
		{ key: 'preset', label: 'Provider', type: 'select', options: presets },
		{ key: 'resolver_url', label: 'Resolver address', hint: 'An https:// address; used when no provider is picked' },
		{ key: 'listen_port', label: 'Listens on port', hint: 'Each resolver needs its own port, for example 5053' },
		{ key: 'bootstrap_dns', label: 'Used to find the resolver', hint: 'Plain DNS servers separated by commas, for example 1.1.1.1,1.0.0.1' }
	];
	let open = $state(false);
	let editId = $state<string | null>(null);
	let initial = $state<Record<string, string | boolean>>({});
	const openForm = (i?: { id: string; resolver: string; port: string; bootstrap: string }) => {
		editId = i?.id ?? null;
		const known = presets.some((p) => p.value && p.value === i?.resolver);
		initial = {
			preset: known ? (i?.resolver ?? '') : '',
			resolver_url: i?.resolver ?? '',
			listen_port: i?.port ?? String(5053 + (d.data?.instances.length ?? 0)),
			bootstrap_dns: i?.bootstrap ?? '1.1.1.1,1.0.0.1'
		};
		open = true;
	};
	async function save(v: Record<string, string | boolean>) {
		const url = String(v.preset || v.resolver_url).trim();
		const port = String(v.listen_port).trim();
		const taken = d.data?.instances.some((i) => i.port === port && i.id !== editId);
		if (!/^https:\/\/\S+$/.test(url) || !/^\d{2,5}$/.test(port) || taken) {
			toast.error(taken ? 'That port is already used by another resolver' : 'Check the resolver address and port');
			throw new Error('invalid');
		}
		const set = { resolver_url: url, listen_port: port };
		await stage(async () => {
			const id = editId ?? (await addSection('https-dns-proxy', 'https-dns-proxy', set)).section;
			if (editId) await setOptions('https-dns-proxy', id, set);
			const boot = String(v.bootstrap_dns).trim();
			if (boot) await setOptions('https-dns-proxy', id, { bootstrap_dns: boot });
			else if (editId) await deleteOption('https-dns-proxy', id, 'bootstrap_dns').catch(() => {});
		});
	}
	const toggleForce = () =>
		d.data?.mainId &&
		stage(() => setOptions('https-dns-proxy', d.data?.mainId ?? '', { force_dns: d.data?.forceDns ? '0' : '1' })).catch(() => {});
	async function remove() {
		const id = del.id;
		if (id) await stage(() => deleteSection('https-dns-proxy', id)).catch(() => {});
	}
</script>

<div class="grid gap-6">
	<div class="grid gap-2">
		<KvCard
			title="HTTPS DNS proxy"
			rows={d.data && [
				['Status', d.data.running === null ? 'n/a' : d.data.running ? 'Running' : 'Stopped'],
				['Version', d.data.version],
				["Send all devices' DNS through the router", d.data.forceDns ? 'yes' : 'no']
			]}
		/>
		<div>
			<Button variant="outline" size="sm" onclick={toggleForce}>
				{d.data?.forceDns ? 'Stop redirecting device DNS' : 'Redirect device DNS to the router'}
			</Button>
		</div>
	</div>
	<div class="grid gap-2">
		<div class="flex justify-end"><Button size="sm" onclick={() => openForm()}>Add resolver</Button></div>
		<DataTable
			rows={d.data?.instances}
			empty="No resolvers. DNS goes out unencrypted."
			columns={[
				{ key: 'resolver', label: 'Resolver', class: 'font-mono text-xs' },
				{ key: 'port', label: 'Listens on port' },
				{ key: 'bootstrap', label: 'Used to find the resolver' },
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
</div>

<FormDialog bind:open title={editId ? 'Edit resolver' : 'Add resolver'} {fields} {initial} onsave={save} />
<Confirm
	bind:open={del.open}
	title="Delete this resolver?"
	description="The change is staged. Deleting the last resolver leaves DNS unencrypted."
	action="Delete"
	onconfirm={remove}
/>
