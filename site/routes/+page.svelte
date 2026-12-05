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

<div class="sky relative isolate overflow-hidden text-foreground">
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
		<section class="grid justify-items-center gap-6 pt-12 pb-16 text-center">
			<NyxLogo class="size-20" live />
			<h1 class="max-w-3xl text-4xl font-semibold tracking-tight sm:text-5xl">
				The OpenWrt admin page you can read
			</h1>
			<p class="max-w-2xl text-lg text-white/80">
				Nyx is a fast admin UI for OpenWrt. Plain labels, changes that undo themselves if they cut
				you off, and about 2 MB on flash. It runs next to LuCI and needs no extra daemon.
			</p>
			<div class="flex flex-wrap justify-center gap-3">
				<Button size="lg" href="/nyx/"><PlayIcon />Try the live demo</Button>
				<Button size="lg" variant="outline" href="#install">Install on a router</Button>
			</div>
			<p class="text-sm text-white/80">
				The demo runs a simulated router in your browser. Nothing you change leaves the tab.
			</p>
			<img
				src="/screenshots/overview.jpg"
				alt="Nyx overview page with a router's internet, system and memory cards"
				width="1360"
				height="840"
				class="mt-6 w-full rounded-xl border shadow-2xl"
			/>
		</section>

		<Separator class="my-12" />

		<section class="grid gap-6">
			<h2 class="text-2xl font-semibold tracking-tight">What makes it different</h2>
			<div class="grid gap-4 sm:grid-cols-2">
				{#each features as f (f.title)}
					<Card.Root>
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

		<section class="grid gap-6">
			<h2 class="text-2xl font-semibold tracking-tight">A look around</h2>
			<div class="grid gap-6 md:grid-cols-2">
				{#each shots as s (s.src)}
					<figure class="grid gap-2">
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
		</section>

		<Separator class="my-12" />

		<section id="install" class="grid gap-4">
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
