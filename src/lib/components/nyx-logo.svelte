<script lang="ts">
	// n and x set corner to corner on a 128 grid: 16-unit strokes, 30-unit radii. Theme colours, so it
	// flips with light and dark. Keep the shapes in step with static/favicon.svg and site/static/favicon.svg.
	let { class: className = '', live = false }: { class?: string; live?: boolean } = $props();
</script>

<svg viewBox="-40 -40 208 208" class={className} class:live role="img" aria-label="Nyx">
	<rect x="-40" y="-40" width="208" height="208" rx="48" class="tile" />
	<g class="glyph">
		<path d="M4 64V34a30 30 0 0 1 60 0v30H48V34a14 14 0 0 0-28 0v30Z" />
		<g class="x">
			<rect x="86" y="51.6" width="16" height="84.8" transform="rotate(45 94 94)" />
			<rect x="86" y="51.6" width="16" height="84.8" transform="rotate(-45 94 94)" />
		</g>
	</g>
</svg>

<style>
	/* Theme variables rather than utility classes, so any build that imports theme.css draws it right. */
	.tile {
		fill: var(--foreground);
	}
	.glyph {
		fill: var(--background);
	}
	/* live: the x turns a quarter now and then, like a signal going out */
	.live .x {
		transform-origin: 94px 94px;
		animation: turn 4s cubic-bezier(0.7, 0, 0.3, 1) infinite;
	}
	@keyframes turn {
		0%,
		70% {
			rotate: 0deg;
		}
		100% {
			rotate: 90deg;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.live .x {
			animation: none;
		}
	}
</style>
