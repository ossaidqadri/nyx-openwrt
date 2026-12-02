<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { poll } from '$lib/poll.svelte';
	import { cron } from '$lib/system';

	const jobs = poll('Scheduled tasks', cron, 60000);
</script>

<DataTable
	rows={jobs.data?.map((line) => ({ line }))}
	empty="No scheduled tasks."
	columns={[{ key: 'line', label: 'Crontab entry (root)', class: 'font-mono text-xs' }]}
/>
