<script lang="ts">
	import * as Dialog from '$lib/components/ui/dialog';
	import WifiQr from '$lib/components/wifi-qr.svelte';
	import type { QrNetwork } from '$lib/wifi-qr';

	let { open = $bindable(false), network }: { open?: boolean; network: QrNetwork | null } = $props();
</script>

<Dialog.Root bind:open>
	<Dialog.Content class="max-w-sm">
		<Dialog.Header>
			<Dialog.Title>Join {network?.ssid ?? ''}</Dialog.Title>
			<Dialog.Description>
				Point a phone camera at this code to join. It contains the Wi-Fi password, so only show it to
				people you would give the password to.
			</Dialog.Description>
		</Dialog.Header>
		{#if network}<WifiQr {network} class="mx-auto w-64" />{/if}
	</Dialog.Content>
</Dialog.Root>
