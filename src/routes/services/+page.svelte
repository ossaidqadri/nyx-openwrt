<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { type InitScript, services } from '$lib/api';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { type ServiceAction, serviceAction } from '$lib/write';

	const list = poll('Services', services, 15000);
	let pending = $state<{ name: string; action: ServiceAction } | null>(null);
	let open = $state(false);

	const ask = (name: string, action: ServiceAction) => {
		pending = { name, action };
		open = true;
	};
	async function run() {
		if (!pending) return;
		const { name, action } = pending;
		try {
			await serviceAction(name, action);
			toast.success(`${name}: ${action} done`);
			list.refresh();
		} catch {
			toast.error(`${name}: ${action} failed (write access not installed?)`);
		}
	}
	const actions = (s: InitScript): ServiceAction[] => [
		'restart',
		'reload',
		s.running ? 'stop' : 'start',
		s.enabled ? 'disable' : 'enable'
	];
</script>

<DataTable
	rows={list.data?.map((s) => ({
		order: s.start ?? '',
		name: s.name,
		state: s.running === null ? 'No background process' : s.running ? 'Running' : 'Stopped',
		boot: s.enabled ? 'Enabled' : 'Disabled',
		actions: actions(s)
	}))}
	columns={[
		{ key: 'name', label: 'Service', class: 'font-medium' },
		{ key: 'boot', label: 'Starts at boot' },
		{ key: 'state', label: 'State' },
		{ key: 'order', label: 'Boot order' },
		{ key: 'actions', label: '' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'state'}
			<Badge variant={row.state === 'Running' ? 'default' : row.state === 'No background process' ? 'outline' : 'destructive'}>{row.state}</Badge>
		{:else if key === 'actions'}
			<span class="flex gap-1">
				{#each row.actions as a (a)}
					<Button variant="ghost" size="sm" class="capitalize" onclick={() => ask(row.name, a)}>{a}</Button>
				{/each}
			</span>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>

<Confirm
	bind:open
	title={pending ? `${pending.action} ${pending.name}?` : ''}
	description="Stopping or restarting a service can drop your connection to the router for a moment."
	action="Yes, do it"
	onconfirm={run}
/>
