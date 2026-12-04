<script lang="ts">
	// Keep the shapes in step with static/favicon.svg.
	let { class: className = '', live = false }: { class?: string; live?: boolean } = $props();
	const uid = $props.id();
</script>

<svg viewBox="0 0 64 64" class={className} class:live role="img" aria-label="Nyx">
	<defs>
		<linearGradient id="{uid}-bg" x1="0" y1="0" x2="1" y2="1">
			<stop offset="0" stop-color="#2b2c72" />
			<stop offset="1" stop-color="#11143a" />
		</linearGradient>
	</defs>
	<rect width="64" height="64" rx="14" fill="url(#{uid}-bg)" />
	<path fill="#f1f5ff" d="M30.25 12A20 20 0 1 0 49.27 37.36A16 16 0 0 1 30.25 12Z" />
	<g fill="none" stroke="#f1f5ff" stroke-width="3.5" stroke-linecap="round">
		<path class="arc" d="M36 25A6 6 0 0 1 42 31" />
		<path class="arc outer" d="M36 19.5A11.5 11.5 0 0 1 47.5 31" />
	</g>
	<circle class="led" cx="36" cy="31" r="3" fill="#38bdf8" />
</svg>

<style>
	/* live: the signal arcs light up in turn, like a router broadcasting */
	.live .arc {
		animation: send 2.4s ease-in-out infinite;
	}
	.live .outer {
		animation-delay: 0.3s;
	}
	.live .led {
		transform-origin: 36px 31px;
		animation: blink 2.4s ease-in-out infinite;
	}
	@keyframes send {
		0%,
		100% {
			opacity: 0.35;
		}
		25%,
		50% {
			opacity: 1;
		}
	}
	@keyframes blink {
		50% {
			opacity: 0.55;
			scale: 0.8;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.live .arc,
		.live .led {
			animation: none;
		}
	}
</style>
