<script lang="ts">
	import type { Snippet } from 'svelte';
	import { type Figure, mountFigure } from '$lib/hairline';

	let {
		name,
		online = null,
		class: className = '',
		fallback
	}: { name: string; online?: boolean | null; class?: string; fallback?: Snippet } = $props();

	let figure = $state<Figure | null>(null);
	let failed = $state(false);

	function attach(host: HTMLElement) {
		// A hand that can't hover gets one walk through the figure's tour.
		const lap = !matchMedia('(hover: hover) and (pointer: fine)').matches;
		let gone = false;
		let handle: { destroy(): void } | undefined;
		mountFigure(name, host, lap).then(
			(h) => {
				if (gone) return h.destroy();
				handle = h;
				figure = h.figure;
			},
			() => (failed = true)
		);
		return () => {
			gone = true;
			figure = null;
			handle?.destroy();
		};
	}

	$effect(() => {
		if (online !== null) figure?.online?.(online);
	});
</script>

{#if failed}
	{@render fallback?.()}
{:else}
	<!-- 5:4 like the figure's viewBox, so the box is reserved before it draws -->
	<div aria-hidden="true" class={['aspect-[5/4]', className]} {@attach attach}></div>
{/if}

<style>
	/* Router lights are yellow; the rest of a figure keeps the engine's own black and white. */
	:global([data-hairline] > svg circle.dot:not(.off)) {
		fill: #facc15;
	}
	:global([data-hairline] > svg circle.dot.m:not(.off)) {
		fill: #ca9a0c;
	}
</style>
