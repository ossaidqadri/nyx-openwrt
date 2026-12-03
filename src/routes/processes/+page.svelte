<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { Input } from '$lib/components/ui/input';
	import { poll } from '$lib/poll.svelte';
	import { processes } from '$lib/status';

	const list = poll('Processes', processes, 5000);
	let q = $state('');
	const states: Record<string, string> = { R: 'Running', S: 'Sleeping', D: 'Waiting for disk', I: 'Idle', Z: 'Zombie', T: 'Stopped' };
	const rows = $derived(
		list.data
			?.filter((p) => p.cmd.toLowerCase().includes(q.toLowerCase()))
			.map((p) => ({ ...p, stat: states[p.stat.charAt(0)] ?? p.stat }))
	);
</script>

<Input placeholder="Filter by command" bind:value={q} class="mb-4 max-w-sm" />
<DataTable
	rows={rows}
	columns={[
		{ key: 'pid', label: 'PID' },
		{ key: 'user', label: 'User' },
		{ key: 'stat', label: 'State' },
		{ key: 'cpu', label: 'CPU (%)', class: 'text-right' },
		{ key: 'mem', label: 'Memory (%)', class: 'text-right' },
		{ key: 'cmd', label: 'Command', class: 'max-w-md truncate font-mono text-xs' }
	]}
/>
