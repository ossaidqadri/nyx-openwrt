<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { bandOf, wireless } from '$lib/api';
	import DataTable from '$lib/components/data-table.svelte';
	import { Button } from '$lib/components/ui/button';
	import { tag } from '$lib/raw.svelte';
	import { type AirNet, scan } from '$lib/status';

	let devices = $state<{ band: string; dev: string }[]>([]);
	let results = $state<Record<string, AirNet[]>>({});
	let busy = $state('');

	$effect(() => {
		wireless().then((w) => {
			devices = w
				.filter((i) => i.config.mode === 'ap' && String(i.config.multi_ap) !== '1')
				.map((i) => ({ dev: i.ifname, band: bandOf(i) || 'Wi-Fi' }));
		});
	});

	async function run(dev: string) {
		busy = dev;
		try {
			results[dev] = await scan(dev);
		} catch (e) {
			toast.error(`Scan failed: ${e instanceof Error ? e.message : e}`);
		} finally {
			busy = '';
		}
	}
</script>

<p class="mb-4 text-sm text-muted-foreground">
	A scan makes the radio leave its channel for a moment, so connected devices may stall briefly.
</p>
<div class="grid gap-8">
	{#each devices as d (d.dev)}
		<div>
			<div class="mb-2 flex items-center gap-3">
				<h2 class="font-medium">{tag(d.band, d.dev)}</h2>
				<Button size="sm" disabled={busy !== ''} onclick={() => run(d.dev)}>
					{busy === d.dev ? 'Scanning…' : 'Scan'}
				</Button>
			</div>
			<DataTable
				rows={(results[d.dev] ?? []).map((n) => ({ ...n, signal: `${n.signal} dBm` }))}
				empty={d.dev in results ? 'No networks found.' : 'Press Scan to look for nearby networks.'}
				columns={[
					{ key: 'ssid', label: 'Network', class: 'font-medium' },
					{ key: 'channel', label: 'Channel' },
					{ key: 'signal', label: 'Signal', class: 'text-right' },
					{ key: 'encryption', label: 'Security' },
					{ key: 'bssid', label: 'BSSID', class: 'font-mono text-xs' }
				]}
			/>
		</div>
	{/each}
</div>
