<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import { bytes } from '$lib/format';
	import { poll } from '$lib/poll.svelte';
	import { connections } from '$lib/status';

	const list = poll('Connections', connections, 5000);
	const rows = $derived(
		list.data?.map((c) => ({
			proto: c.proto.toUpperCase(),
			src: c.sport ? `${c.src}:${c.sport}` : c.src,
			dst: c.dport ? `${c.dst}:${c.dport}` : c.dst,
			bytes: c.bytes ? bytes(c.bytes) : '',
			timeout: `${c.timeout}s`
		}))
	);
	// Per-client connection count; bytes are 0 unless conntrack accounting is on.
	const perClient = $derived(
		Object.entries(
			(list.data ?? []).reduce<Record<string, number>>((m, c) => {
				m[c.src] = (m[c.src] ?? 0) + 1;
				return m;
			}, {})
		)
			.map(([ip, n]) => ({ ip, n }))
			.sort((a, b) => b.n - a.n)
			.slice(0, 8)
	);
</script>

<div class="grid gap-6">
	<div>
		<h2 class="mb-2 text-sm font-medium text-muted-foreground">Busiest sources (connection count)</h2>
		<DataTable
			rows={list.data ? perClient : undefined}
			columns={[
				{ key: 'ip', label: 'Source' },
				{ key: 'n', label: 'Connections', class: 'text-right' }
			]}
		/>
	</div>
	<div>
		<h2 class="mb-2 text-sm font-medium text-muted-foreground">All tracked connections</h2>
		<DataTable
			{rows}
			columns={[
				{ key: 'proto', label: 'Proto' },
				{ key: 'src', label: 'Source', class: 'font-mono text-xs' },
				{ key: 'dst', label: 'Destination', class: 'font-mono text-xs' },
				{ key: 'bytes', label: 'Bytes', class: 'text-right' },
				{ key: 'timeout', label: 'Expires', class: 'text-right' }
			]}
		/>
	</div>
</div>
