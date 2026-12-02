<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { poll } from '$lib/poll.svelte';
	import { leds } from '$lib/system';

	const l = poll('LEDs', leds, 60000);
</script>

<DataTable
	rows={l.data}
	columns={[
		{ key: 'name', label: 'Name', class: 'font-medium' },
		{ key: 'sysfs', label: 'LED', class: 'font-mono text-xs' },
		{ key: 'trigger', label: 'Trigger' },
		{ key: 'detail', label: 'Options' }
	]}
/>
