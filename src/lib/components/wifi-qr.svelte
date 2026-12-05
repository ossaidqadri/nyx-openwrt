<script lang="ts">
	import { type QrNetwork, wifiQrString } from '$lib/wifi-qr';

	let { network, class: className = '' }: { network: QrNetwork; class?: string } = $props();

	// uqr is loaded on first use so the code reaches the browser only when a QR is shown.
	const svg = $derived(
		import('uqr').then(({ renderSVG }) =>
			renderSVG(wifiQrString(network), { border: 2, blackColor: '#000', whiteColor: '#fff' })
		)
	);
</script>

{#await svg then markup}
	<div class="aspect-square rounded-md bg-white {className}" role="img" aria-label="QR code to join {network.ssid}">
		{@html markup}
	</div>
{/await}
