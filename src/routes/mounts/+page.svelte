<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { bytes } from '$lib/format';
	import { mountPurpose } from '$lib/labels';
	import { poll } from '$lib/poll.svelte';
	import { mounts } from '$lib/system';

	const m = poll('Mount points', mounts, 30000);
</script>

<DataTable
	rows={m.data?.map((x) => ({
		...x,
		purpose: mountPurpose[x.mount] ?? '',
		size: bytes(x.size),
		free: bytes(x.avail),
		used: `${Math.round(((x.size - x.avail) / x.size) * 100)}%`
	}))}
	columns={[
		{ key: 'mount', label: 'Mounted on', class: 'font-mono text-xs' },
		{ key: 'purpose', label: 'What it holds' },
		{ key: 'device', label: 'Device', class: 'font-mono text-xs' },
		{ key: 'size', label: 'Size', class: 'text-right' },
		{ key: 'free', label: 'Free', class: 'text-right' },
		{ key: 'used', label: 'Used', class: 'text-right' }
	]}
/>
<p class="mt-4 max-w-xl text-sm text-muted-foreground">
	Read-only. Adding or changing mount points needs the block-mount package, which is not installed.
</p>
