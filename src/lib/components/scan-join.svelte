<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { bandOf, wireless } from '$lib/api';
	import DataTable from '$lib/components/data-table.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { type AirNet, scan } from '$lib/status';

	let {
		open = $bindable(false),
		onpick
	}: { open?: boolean; onpick: (net: AirNet, device: string) => void } = $props();

	let devices = $state<{ dev: string; band: string }[]>([]);
	let dev = $state('');
	let results = $state<AirNet[]>([]);
	let busy = $state(false);
	$effect(() => {
		if (!open) return;
		results = [];
		wireless().then((w) => {
			devices = w
				.filter((i) => i.config.mode === 'ap' && String(i.config.multi_ap) !== '1')
				.map((i) => ({ dev: i.ifname, band: bandOf(i) || 'Wi-Fi' }));
			dev = devices[0]?.dev ?? '';
		});
	});
	async function run() {
		busy = true;
		try {
			results = (await scan(dev)).filter((n) => n.ssid);
		} catch (e) {
			toast.error(`Scan failed: ${e instanceof Error ? e.message : e}`);
		} finally {
			busy = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-2xl">
		<Dialog.Header>
			<Dialog.Title>Join a Wi-Fi network</Dialog.Title>
			<Dialog.Description>
				Scanning makes the radio leave its channel for a moment. Do not scan on the radio your own connection depends on.
			</Dialog.Description>
		</Dialog.Header>
		<div class="flex gap-2">
			<NativeSelect.Root bind:value={dev}>
				{#each devices as d (d.dev)}
					<NativeSelect.Option value={d.dev}>{d.band} ({d.dev})</NativeSelect.Option>
				{/each}
			</NativeSelect.Root>
			<Button disabled={busy || !dev} onclick={run}>{busy ? 'Scanning…' : 'Scan'}</Button>
		</div>
		<div class="max-h-[50dvh] overflow-y-auto">
			<DataTable
				rows={results.map((n) => ({ ...n, id: n.bssid }))}
				empty="Press Scan to list nearby networks."
				columns={[
					{ key: 'ssid', label: 'Network', class: 'font-medium' },
					{ key: 'channel', label: 'Channel' },
					{ key: 'signal', label: 'Signal (dBm)' },
					{ key: 'encryption', label: 'Security' },
					{ key: 'id', label: '' }
				]}
			>
				{#snippet cell(row, key)}
					{#if key === 'id'}
						<Button
							size="sm"
							variant="outline"
							disabled={!row.security}
							title={row.security ? undefined : 'WEP and enterprise (802.1X) networks cannot be joined here'}
							onclick={() => {
								onpick(row, dev);
								open = false;
							}}>Join</Button
						>
					{:else}{row[key as keyof typeof row]}{/if}
				{/snippet}
			</DataTable>
		</div>
	</Dialog.Content>
</Dialog.Root>
