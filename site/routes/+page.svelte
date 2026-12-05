<script lang="ts">
	import PlayIcon from '@lucide/svelte/icons/play';
	import NyxLogo from '$lib/components/nyx-logo.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Separator } from '$lib/components/ui/separator';
	import { features, install, shots } from '../content';

	const GITHUB = 'https://github.com/ossaidqadri/nyx-openwrt';

	// A fixed pseudo-random sky: the page is prerendered, so it must not change between builds.
	let seed = 7;
	const rnd = () => {
		seed = (seed * 16807) % 2147483647;
		return seed / 2147483647;
	};
	// Fills in word by word as the hero scrolls, like the otherdev hero statement.
	const statement =
		'Every setting in plain words. Every change staged, applied with a safety net, and undone by itself if it cuts you off.'.split(
			' '
		);

	const stars = Array.from({ length: 80 }, () => ({
		x: rnd() * 100,
		y: rnd() * 100,
		s: rnd() < 0.85 ? 1 : 2,
		o: 0.3 + rnd() * 0.6
	}));
</script>

<style>
	/* Dusk over the whole page: the otherdev sky's opening (brown into navy), lightening to a slate-blue
	   horizon at the bottom. Fixed lengths at the top keep the hero on the dark part. */
	.sky {
		background: linear-gradient(
			to bottom,
			rgb(40 14 1) 0rem,
			rgb(24 38 68) 12rem,
			rgb(24 38 68) 40%,
			rgb(90 118 159) 100%
		);
	}
	/* Scroll scene, CSS only: the hero stays pinned while the sky scrolls behind it, the headline gives
	   way to the statement and its words light up in turn; later blocks rise in as they enter. Browsers
	   without scroll timelines, and reduced motion, get the stacked static page. */
	.layer {
		grid-area: 1 / 1;
	}
	.statement {
		margin-top: 18rem;
	}
	@supports (animation-timeline: view()) {
		@media (prefers-reduced-motion: no-preference) {
			.hero {
				height: 240vh;
				view-timeline-name: --hero;
			}
			.stage {
				position: sticky;
				top: 0;
				min-height: 100svh;
				align-content: center;
			}
			.statement {
				margin-top: 0;
				animation: show linear both;
				animation-timeline: --hero;
				animation-range: contain 12% contain 18%;
			}
			.headline {
				animation: hide linear both;
				animation-timeline: --hero;
				animation-range: contain 4% contain 14%;
			}
			.word {
				opacity: 0.25;
				animation: lit linear both;
				animation-timeline: --hero;
				animation-range: contain calc(20% + var(--i) * var(--step)) contain
					calc(23% + var(--i) * var(--step));
			}
			/* The overview screenshot grows to full size while pinned. */
			.zoom {
				height: 180vh;
				view-timeline-name: --zoom;
			}
			.zoom-stage {
				position: sticky;
				top: 0;
				min-height: 100svh;
				display: grid;
				place-items: center;
			}
			.zoom img {
				animation: grow linear both;
				animation-timeline: --zoom;
				animation-range: contain 0% contain 60%;
			}
			/* A look around: pinned, the screenshots take turns as you scroll. */
			.tour {
				height: 420vh;
				view-timeline-name: --tour;
			}
			.tour-stage {
				position: sticky;
				top: 0;
				min-height: 100svh;
				align-content: center;
			}
			.slides {
				grid-template-columns: 1fr;
			}
			.slide {
				grid-area: 1 / 1;
				animation: turn linear both;
				animation-timeline: --tour;
				animation-range: contain calc(var(--i) * 25% - 5%) contain calc(var(--i) * 25% + 30%);
			}
			.rise {
				animation: rise linear both;
				animation-timeline: view();
				animation-range: entry 0% entry 80%;
			}
		}
	}
	@keyframes hide {
		to {
			opacity: 0;
			translate: 0 -3rem;
			pointer-events: none;
		}
	}
	@keyframes show {
		from {
			opacity: 0;
			translate: 0 3rem;
		}
	}
	@keyframes lit {
		to {
			opacity: 1;
		}
	}
	@keyframes grow {
		from {
			scale: 0.7;
			opacity: 0.5;
			border-radius: 2rem;
		}
	}
	@keyframes turn {
		0% {
			opacity: 0;
			translate: 0 2rem;
		}
		15%,
		85% {
			opacity: 1;
			translate: 0 0;
		}
		100% {
			opacity: 0;
			translate: 0 -2rem;
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 4rem;
		}
	}
	/* Hairline figures sit on the card, in the theme's greys. */
	.figure {
		--hairline-plate: var(--card);
		--hairline-hi: var(--foreground);
		--hairline-edge: oklch(0.72 0 0);
		--hairline-mid: oklch(0.48 0 0);
		--hairline-lo: oklch(0.32 0 0);
	}
	/* Stars only in the dark part. */
	.stars {
		mask-image: linear-gradient(to bottom, #000 40%, transparent);
	}
</style>

<svelte:head>
	<title>Nyx: a plain-language admin UI for OpenWrt</title>
	<meta
		name="description"
		content="Nyx is a fast admin UI for OpenWrt: plain labels, every change staged and rolled back if it cuts you off, about 2 MB on flash. Try the live demo."
	/>
</svelte:head>

<div class="sky relative isolate overflow-x-clip text-foreground">
	<div aria-hidden="true" class="stars pointer-events-none absolute inset-x-0 top-0 -z-10 h-[50rem]">
		{#each stars as s, i (i)}
			<span
				class="absolute rounded-full bg-white"
				style="left:{s.x}%;top:{s.y}%;width:{s.s}px;height:{s.s}px;opacity:{s.o}"
			></span>
		{/each}
	</div>

	<header class="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
		<a href="/" class="flex items-center gap-2 font-semibold">
			<NyxLogo class="size-8" />Nyx
		</a>
		<Button variant="ghost" size="sm" href={GITHUB}>GitHub</Button>
	</header>

	<main class="mx-auto max-w-5xl px-6 pb-24">
		<section class="hero">
			<div class="stage grid justify-items-center gap-6 pt-12 pb-16 text-center">
				<NyxLogo class="size-20" live />
				<div class="grid justify-items-center">
					<div class="layer headline grid justify-items-center gap-6">
						<h1 class="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
							The OpenWrt admin page you can read
						</h1>
						<p class="max-w-2xl text-lg text-white/80">
							Nyx is a fast admin UI for OpenWrt. Plain labels, changes that undo themselves if they
							cut you off, and about 2 MB on flash. It runs next to LuCI and needs no extra daemon.
						</p>
					</div>
					<p
						class="layer statement max-w-3xl text-3xl font-semibold tracking-tight sm:text-4xl"
						style="--step: calc(60% / {statement.length})"
					>
						{#each statement as w, i (i)}<span class="word" style="--i: {i}">{w}</span>{' '}{/each}
					</p>
				</div>
				<div class="flex flex-wrap justify-center gap-3">
					<Button size="lg" href="/nyx/"><PlayIcon />Try the live demo</Button>
					<Button size="lg" variant="outline" href="#install">Install on a router</Button>
				</div>
				<p class="text-sm text-white/80">
					The demo runs a simulated router in your browser. Nothing you change leaves the tab.
				</p>
			</div>
		</section>

		<section class="zoom">
			<div class="zoom-stage">
				<img
					src="/screenshots/overview.jpg"
				alt="Nyx overview page with a router's internet, system and memory cards"
				width="1360"
				height="840"
					class="w-full rounded-xl border shadow-2xl"
				/>
			</div>
		</section>

		<Separator class="my-12" />

		<section class="grid gap-6">
			<h2 class="text-2xl font-semibold tracking-tight">What makes it different</h2>
			<div class="grid gap-4 sm:grid-cols-2">
				{#each features as f (f.title)}
					<Card.Root class="rise">
						<div
							aria-hidden="true"
							class="figure mx-auto aspect-[5/4] w-full max-w-72"
							{@attach (el) => {
								const fig = f.figure(el, { play: true, intensity: 0.6 });
								return () => fig.destroy();
							}}
						></div>
						<Card.Header>
							<Card.Title class="flex items-center gap-2">
								{f.title}
								{#if f.badge}<Badge variant="secondary">{f.badge}</Badge>{/if}
							</Card.Title>
							<Card.Description>{f.text}</Card.Description>
						</Card.Header>
					</Card.Root>
				{/each}
			</div>
		</section>

		<Separator class="my-12" />

		<section class="tour">
			<div class="tour-stage grid gap-6">
			<h2 class="text-2xl font-semibold tracking-tight">A look around</h2>
			<div class="slides grid gap-6 md:grid-cols-2">
				{#each shots as s, i (s.src)}
					<figure class="slide grid gap-2" style="--i: {i}">
						<img
							src={s.src}
							alt={s.alt}
							width="1360"
							height="840"
							loading="lazy"
							class="rounded-lg border"
						/>
						<figcaption class="text-sm text-white/75">{s.caption}</figcaption>
					</figure>
				{/each}
			</div>
			</div>
		</section>

		<Separator class="my-12" />

		<section id="install" class="rise grid gap-4">
			<h2 class="text-2xl font-semibold tracking-tight">Install on a router</h2>
			<p class="text-white/75">
				Each tagged release is a signed apk feed. Check <code>df -h /overlay</code> first: the UI
				takes about 2 MB.
			</p>
			<Card.Root>
				<Card.Content>
					<pre class="overflow-x-auto font-mono text-sm leading-relaxed">{install}</pre>
				</Card.Content>
			</Card.Root>
			<p class="text-white/75">
				Then open <code>https://&lt;router&gt;/nyx/</code>. <code>nyx-ui-write</code> is the opt-in
				write permission; without it every page loads but nothing can be edited. Developed against
				OpenWrt 25.12; other targets are untested.
			</p>
		</section>
	</main>

	<footer class="border-t py-8 text-center text-sm text-white/75">
		MIT licence ·
		<a class="underline underline-offset-4" href={GITHUB}>github.com/ossaidqadri/nyx-openwrt</a>
	</footer>
</div>
