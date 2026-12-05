<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { sysInfo } from '$lib/api';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Input } from '$lib/components/ui/input';
	import { poll } from '$lib/poll.svelte';
	import { type Room, roomCheck } from '$lib/room';
	import { packages } from '$lib/system';
	import {
		availablePackages,
		installPackage,
		removePackage,
		updateLists,
		validPackage
	} from '$lib/write';

	const pk = poll('Software', packages, 300000);
	let q = $state('');
	const rows = $derived(pk.data?.filter((p) => p.name.includes(q.toLowerCase())));
	let available = $state<{ name: string; version: string; desc: string; sizeKb?: number }[] | null>(null);
	const found = $derived(
		available && q.length >= 2
			? available.filter((p) => p.name.includes(q.toLowerCase())).slice(0, 50)
			: []
	);

	let pending = $state<{ op: 'install' | 'remove'; name: string } | null>(null);
	let open = $state(false);
	let freeKb = $state(0);
	let room = $state<Room | null>(null);
	async function ask(op: 'install' | 'remove', name: string) {
		if (!validPackage(name)) return toast.error('Not a valid package name');
		freeKb = (await sysInfo().catch(() => null))?.root.free ?? 0;
		room = op === 'install' ? roomCheck(freeKb, available?.find((p) => p.name === name)?.sizeKb) : null;
		pending = { op, name };
		open = true;
	}
	async function run() {
		if (!pending) return;
		const { op, name } = pending;
		if (room && !room.ok) return; // the dialog already says why
		try {
			const r = await (op === 'install' ? installPackage(name) : removePackage(name));
			if (r.code === 0) toast.success(`${name}: ${op} done`);
			else toast.error(`${name}: ${op} failed. ${(r.stderr || r.stdout || '').slice(0, 200)}`);
			pk.refresh();
		} catch {
			toast.error('Not allowed (write access not installed?)');
		}
	}
	async function update() {
		try {
			const r = await updateLists();
			toast[r.code === 0 ? 'success' : 'error'](r.code === 0 ? 'Package lists updated' : 'Update failed');
			available = await availablePackages();
		} catch {
			toast.error('Not allowed (write access not installed?)');
		}
	}
	async function browse() {
		try {
			available = await availablePackages();
		} catch {
			toast.error('Not allowed (permission file not installed?)');
		}
	}
</script>

<div class="mb-4 flex flex-wrap items-center gap-2">
	<Input placeholder="Filter installed, or search available" bind:value={q} class="max-w-sm" />
	<Button variant="outline" size="sm" onclick={browse}>Load available packages</Button>
	<Button variant="outline" size="sm" onclick={update}>Update lists</Button>
	<span class="text-sm text-muted-foreground">{pk.data ? `${pk.data.length} installed` : ''}</span>
</div>

{#if found.length}
	<div class="mb-6 grid gap-2">
		<h3 class="text-sm font-medium">Available</h3>
		<DataTable
			rows={found.map((p) => ({ ...p, id: p.name }))}
			columns={[
				{ key: 'name', label: 'Package', class: 'font-medium' },
				{ key: 'version', label: 'Version', class: 'font-mono text-xs' },
				{ key: 'desc', label: 'Description' },
				{ key: 'id', label: '' }
			]}
		>
			{#snippet cell(row, key)}
				{#if key === 'id'}
					<Button variant="ghost" size="sm" onclick={() => ask('install', row.name)}>Install</Button>
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
{/if}

<DataTable
	rows={rows?.map((p) => ({ ...p, id: p.name }))}
	columns={[
		{ key: 'name', label: 'Installed package', class: 'font-medium' },
		{ key: 'version', label: 'Version', class: 'font-mono text-xs' },
		{ key: 'id', label: '' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'id'}
			<Button variant="ghost" size="sm" onclick={() => ask('remove', row.name)}>Remove</Button>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>

<Confirm
	bind:open
	title={pending ? `${pending.op} ${pending.name}?` : ''}
	description={pending?.op === 'install'
		? (room?.message ?? '')
		: `Removing a package other services depend on can break them. Flash free now: ${(freeKb / 1024).toFixed(1)} MB.`}
	action={room && !room.ok ? 'Cancel' : pending?.op === 'install' ? 'Install' : 'Remove'}
	onconfirm={run}
/>
