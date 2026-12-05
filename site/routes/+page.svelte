<script lang="ts">
	import PlayIcon from '@lucide/svelte/icons/play';
	import { fade } from 'svelte/transition';
	import AgentInstall from '$lib/components/agent-install.svelte';
	import HairlineFigure from '$lib/components/hairline-figure.svelte';
	import NyxLogo from '$lib/components/nyx-logo.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Carousel from '$lib/components/ui/carousel';
	import type { CarouselAPI } from '$lib/components/ui/carousel/context';
	import { Separator } from '$lib/components/ui/separator';
	import { extras, type Figure, install, shots, stories } from '../content';

	// The story crossing the middle of the screen picks the figure.
	let active = $state(0);
	const watch = (i: number) => (el: HTMLElement) => {
		const io = new IntersectionObserver(([e]) => {
			if (e?.isIntersecting) active = i;
		}, {
			rootMargin: '-45% 0px -45% 0px'
		});
		io.observe(el);
		return () => io.disconnect();
	};

	// Screenshots are a carousel: one at a time, flip through or scroll past.
	let api = $state<CarouselAPI>();
	let current = $state(0);
	$effect(() => {
		const a = api;
		if (!a) return;
		const select = () => (current = a.selectedScrollSnap());
		a.on('select', select);
		return () => a.off('select', select);
	});

	/** Mounts a Hairline figure that plays on its own until the pointer takes over. */
	const figureOf = (figure: Figure) => (el: HTMLElement) => {
		const fig = figure(el, { play: true, intensity: 0.6 });
		return () => fig.destroy();
	};

	const GITHUB = 'https://github.com/ossaidqadri/nyx-openwrt';
	const MESHKEEPER = 'https://meshkeeper.ossaid.workers.dev';
	const MESHKEEPER_GITHUB = 'https://github.com/ossaidqadri/meshkeeper';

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

	// Screenshots are 2560x1600 (1280x800 at 2x).
	const SHOT = { width: 1280, height: 800 };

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
			.zoom-shot {
				animation: grow linear both;
				animation-timeline: --zoom;
				animation-range: contain 0% contain 60%;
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
		}
	}
	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 4rem;
		}
	}
	/* Deep shadow plus a faint slate glow from the sky's horizon colour. */
	.window {
		box-shadow:
			0 24px 48px -16px rgb(0 0 0 / 0.6),
			0 0 40px -8px rgb(90 118 159 / 0.35);
	}
	/* Hairline figures sit on the card, in the theme's greys. */
	.figure {
		--hairline-plate: var(--card);
		--hairline-hi: var(--foreground);
		--hairline-edge: oklch(0.72 0 0);
		--hairline-mid: oklch(0.48 0 0);
		--hairline-lo: oklch(0.32 0 0);
	}
	/* In the hero the figure stands on the night sky: plates take the sky's navy so it reads as a solid object, not a box. */
	.figure.on-sky {
		--hairline-plate: rgb(24 38 68);
		/* the card greys vanish on navy; lighter, sky-tinted lines instead */
		--hairline-edge: rgb(214 224 240);
		--hairline-mid: rgb(150 168 198);
		--hairline-lo: rgb(104 124 160);
		filter: drop-shadow(0 0 12px rgb(150 180 230 / 0.25));
	}
	/* Stars only in the dark part. */
	.stars {
		mask-image: linear-gradient(to bottom, #000 40%, transparent);
	}
</style>

{#snippet browser(src: string, alt: string, lazy = false)}
	<!-- A plain browser window around each screenshot, so it reads as the app, not a picture of it. -->
	<div class="window overflow-hidden rounded-xl border border-white/15 bg-card">
		<div aria-hidden="true" class="flex items-center gap-3 border-b border-white/10 px-4 py-2.5">
			<div class="flex gap-1.5">
				{#each [0, 1, 2] as d (d)}<span class="size-2.5 rounded-full bg-white/20"></span>{/each}
			</div>
			<span class="mx-auto rounded-md bg-white/5 px-3 py-0.5 font-mono text-xs text-white/55">router.lan/nyx/</span>
			<span class="w-[2.625rem]"></span>
		</div>
		<img {src} {alt} {...SHOT} loading={lazy ? 'lazy' : 'eager'} class="block w-full" />
	</div>
{/snippet}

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
		<nav class="flex gap-1">
			<Button variant="ghost" size="sm" href={MESHKEEPER}>meshkeeper</Button>
			<Button variant="ghost" size="sm" href={GITHUB}>GitHub</Button>
		</nav>
	</header>

	<main class="mx-auto max-w-5xl px-6 pb-24">
		<section class="hero">
			<div class="stage grid items-center gap-10 pt-12 pb-16 md:grid-cols-[1fr_1.15fr]">
				<div class="grid justify-items-start gap-6">
					<div class="grid">
						<div class="layer headline grid gap-6">
							<h1 class="text-4xl font-semibold tracking-tight sm:text-5xl">The OpenWrt admin page you can read</h1>
							<p class="text-lg text-white/80">
								Nyx is a fast admin UI for OpenWrt. Plain labels, changes that undo themselves if they cut you
								off, and about 2 MB on flash. It runs next to LuCI and needs no extra daemon.
							</p>
						</div>
						<p
							class="layer statement text-3xl font-semibold tracking-tight sm:text-4xl"
							style="--step: calc(60% / {statement.length})"
						>
							{#each statement as w, i (i)}<span class="word" style="--i: {i}">{w}</span>{' '}{/each}
						</p>
					</div>
					<div class="flex flex-wrap gap-3">
						<Button size="lg" href="/nyx/"><PlayIcon />Try the live demo</Button>
						<Button size="lg" variant="outline" href="#install">Install on a router</Button>
					</div>
					<p class="text-sm text-white/80">
						The demo runs a simulated router in your browser. Nothing you change leaves the tab.
					</p>
				</div>
				<!-- The login page's router: its yellow lights blink in turn while "online". -->
				<div data-theme="dark" class="figure on-sky w-full max-md:order-first max-md:mx-auto max-md:max-w-md md:scale-125">
					<HairlineFigure name="router" online class="w-full" />
				</div>
			</div>
		</section>

		<section class="zoom">
			<div class="zoom-stage">
				<div class="zoom-shot w-full">
					{@render browser('/screenshots/overview.webp', "Nyx overview page with a router's internet, system and memory cards")}
				</div>
			</div>
		</section>

		<!-- One figure panel stays put while the stories scroll past; it changes to the story in view. -->
		<section class="grid gap-10 py-16 md:grid-cols-2">
			<div aria-hidden="true" class="hidden md:block">
				<div class="figure sticky top-[15svh] grid aspect-[5/4] w-full overflow-hidden rounded-3xl border bg-card">
					{#each stories.filter((_, i) => i === active) as st (st.title)}
						<div
							class="[grid-area:1/1]"
							in:fade={{ duration: 400, delay: 150 }}
							out:fade={{ duration: 200 }}
							{@attach figureOf(st.figure)}
						></div>
					{/each}
					<div class="absolute inset-x-0 bottom-4 flex justify-center gap-1.5">
						{#each stories as st, i (st.title)}
							<span class="h-1 rounded-full bg-white transition-all duration-500 {i === active ? 'w-6 opacity-90' : 'w-1.5 opacity-30'}"></span>
						{/each}
					</div>
				</div>
			</div>
			<div>
				{#each stories as st, i (st.title)}
					<article
						class="grid min-h-[70svh] content-center gap-4 transition-opacity duration-500 md:opacity-35 {i === active ? 'md:opacity-100' : ''}"
						{@attach watch(i)}
					>
						<span class="font-mono text-sm text-white/60">0{i + 1}</span>
						<h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">{st.title}</h2>
						<p class="text-lg text-white/80">{st.text}</p>
						<p class="font-medium">{st.proof}</p>
					</article>
				{/each}
			</div>
		</section>

		<section id="install" class="mx-auto max-w-2xl py-16">
			<div class="rise grid gap-5">
				<h2 class="text-3xl font-semibold tracking-tight sm:text-4xl">Try it before it touches your router</h2>
				<p class="text-lg text-white/80">
					The demo is the real interface on a simulated router, right in your browser. Click around,
					change things, break things.
				</p>
				<div><Button size="lg" href="/nyx/"><PlayIcon />Open the live demo</Button></div>
				<Separator class="my-2" />
				<h3 class="text-xl font-semibold">Then put it on your router</h3>
				<p class="text-white/75">
					About 2 MB on flash, no extra daemon, and LuCI stays as it is. Check
					<code>df -h /overlay</code>, then:
				</p>
				<Card.Root>
					<Card.Content>
						<pre class="overflow-x-auto font-mono text-sm leading-relaxed">{install}</pre>
					</Card.Content>
				</Card.Root>
				<AgentInstall product="Nyx" guide="https://nyx-openwrt.ossaid.workers.dev/install-with-ai.md" />
				<p class="text-white/75">
					Open <code>https://&lt;router&gt;/nyx/</code>. Without <code>nyx-ui-write</code> it is
					read-only. Changed your mind? <code>apk del nyx-ui nyx-ui-write</code>. Developed on
					OpenWrt 25.12.
				</p>
			</div>
		</section>

		<section class="rise grid gap-6 py-16">
			<div class="flex items-end justify-between gap-4">
				<h2 class="text-2xl font-semibold tracking-tight">A look around</h2>
				<span class="font-mono text-sm text-white/60">{current + 1} / {shots.length}</span>
			</div>
			<Carousel.Root opts={{ loop: true }} setApi={(a) => (api = a)}>
				<Carousel.Content class="py-8">
					{#each shots as s (s.src)}
						<Carousel.Item class="px-12">
							<figure class="grid gap-3">
								{@render browser(s.src, s.alt, true)}
								<figcaption class="text-center text-sm text-white/75">{s.caption}</figcaption>
							</figure>
						</Carousel.Item>
					{/each}
				</Carousel.Content>
				<Carousel.Previous class="hidden md:inline-flex" />
				<Carousel.Next class="hidden md:inline-flex" />
			</Carousel.Root>
		</section>

		<section class="rise grid gap-6 py-16 text-center">
			<h2 class="text-2xl font-semibold tracking-tight">And the everyday things</h2>
			<div class="mx-auto flex max-w-3xl flex-wrap justify-center gap-2">
				{#each extras as x (x)}<Badge variant="outline" class="px-3 py-1 text-sm">{x}</Badge>{/each}
			</div>
		</section>
		<section class="rise mx-auto grid max-w-2xl gap-3 py-16 text-center">
			<h2 class="text-2xl font-semibold tracking-tight">Using a mesh satellite?</h2>
			<p class="text-white/75">
				<a class="underline underline-offset-4" href={MESHKEEPER}>meshkeeper</a>
				is a tiny EasyMesh controller that lets a stock-firmware satellite like the TP-Link Archer AX12 join
				an OpenWrt router over Wi-Fi and rejoin after a power cut. Same author, built to run together with Nyx. The Mesh page in Nyx shows its status.
			</p>
			<div class="flex flex-wrap justify-center gap-3">
				<Button variant="outline" href={MESHKEEPER}>See meshkeeper</Button>
				<Button variant="ghost" href={MESHKEEPER_GITHUB}>meshkeeper on GitHub</Button>
			</div>
		</section>
	</main>

	<footer class="border-t py-8 text-center text-sm text-white/75">
		MIT licence ·
		<a class="underline underline-offset-4" href={GITHUB}>github.com/ossaidqadri/nyx-openwrt</a>
	</footer>
</div>
