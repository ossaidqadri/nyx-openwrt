<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import LockIcon from '@lucide/svelte/icons/lock';
	import RouterIcon from '@lucide/svelte/icons/router';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { prefersReducedMotion, Spring } from 'svelte/motion';
	import HairlineFigure from '$lib/components/hairline-figure.svelte';
	import NyxLogo from '$lib/components/nyx-logo.svelte';
	import { Alert, AlertDescription } from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as InputGroup from '$lib/components/ui/input-group';
	import { Label } from '$lib/components/ui/label';
	import { Spinner } from '$lib/components/ui/spinner';
	import { savedRouter } from '$lib/router-id';
	import type { RouterStatus } from '$lib/router-status';
	import { login, routerStatus, UbusError } from '$lib/ubus.svelte';

	let password = $state('');
	let shown = $state(false);
	let caps = $state(false);
	let error = $state('');
	let busy = $state(false);
	const router = savedRouter();
	let input = $state<HTMLInputElement | null>(null);
	$effect(() => input?.focus());
	let form = $state<HTMLFormElement | null>(null);

	// Sky and greeting follow the local clock; the horizon glow is the only thing that changes colour.
	const hour = new Date().getHours();
	const sky =
		hour >= 5 && hour < 8
			? { greeting: 'Good morning', glow: 'oklch(0.7 0.15 10 / 0.45)' }
			: hour >= 8 && hour < 17
				? { greeting: 'Good afternoon', glow: 'oklch(0.75 0.12 230 / 0.4)' }
				: hour >= 17 && hour < 20
					? { greeting: 'Good evening', glow: 'oklch(0.75 0.16 55 / 0.45)' }
					: { greeting: hour < 5 ? 'Still up?' : 'Good evening', glow: 'oklch(0.55 0.15 280 / 0.35)' };

	const stars = Array.from({ length: 70 }, () => ({
		x: Math.random() * 100,
		y: Math.random() * 85,
		size: Math.random() < 0.85 ? 1 : 2,
		delay: Math.random() * 6,
		duration: 3 + Math.random() * 4
	}));

	// A small mesh drawn into the sky: brighter stars are routers, sky-blue dots are packets on the links.
	const nodes = [
		[8, 18], [22, 8], [30, 26], [12, 42], [78, 12], [92, 28],
		[70, 30], [10, 80], [26, 92], [85, 78], [72, 92], [94, 60]
	] as const;
	const links = [
		[0, 1], [1, 2], [2, 0], [0, 3], [4, 5], [5, 6],
		[6, 4], [7, 8], [9, 10], [9, 11], [3, 7], [11, 5]
	] as const;
	// Packets run on 8 of the 12 links, alternating direction.
	const packets = links
		.filter((_, i) => i % 3 !== 1)
		.map(([a, b], i) => {
			const [from, to] = i % 2 ? [nodes[a], nodes[b]] : [nodes[b], nodes[a]];
			return { from, to, duration: 2.5 + Math.random() * 2.5, delay: Math.random() * 5 };
		});

	// The router checks the internet itself and answers before sign-in, so this is real status, not decoration.
	const STATUS: Record<RouterStatus, { label: string; dot: string }> = {
		online: { label: 'Online', dot: 'status-on bg-emerald-500' },
		'no-internet': { label: 'No internet', dot: 'bg-destructive' },
		'no-response': { label: 'No response', dot: 'bg-amber-500' },
		unknown: { label: 'Router on', dot: 'bg-muted-foreground' }
	};
	let status = $state<RouterStatus | null>(null);
	$effect(() => {
		let alive = true;
		const check = async () => {
			const s = await routerStatus();
			if (alive) status = s;
		};
		check();
		const timer = setInterval(check, 10000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	});

	// Pointer parallax: the stars drift against the cursor, the moon drifts with it.
	const tilt = new Spring({ x: 0, y: 0 }, { stiffness: 0.05, damping: 0.4 });
	function onpointermove(e: PointerEvent) {
		if (prefersReducedMotion.current || e.pointerType !== 'mouse') return;
		tilt.target = { x: e.clientX / innerWidth - 0.5, y: e.clientY / innerHeight - 0.5 };
	}

	function shake() {
		if (prefersReducedMotion.current) return;
		form?.animate(
			[0, -10, 8, -6, 4, -2, 0].map((x) => ({ transform: `translateX(${x}px)` })),
			{ duration: 420, easing: 'ease-out' }
		);
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await login(password);
			password = '';
		} catch (err) {
			// ubus code 6 is "access denied": the router answered, so the password is wrong. Anything else means it did not.
			const denied = err instanceof UbusError && err.code === 6;
			error = denied ? 'Wrong password.' : "Can't reach the router. Check the connection and try again.";
			if (denied) password = '';
			shake();
		} finally {
			busy = false;
		}
	}
</script>

<main
	{onpointermove}
	class="relative grid min-h-svh grid-cols-1 place-items-center overflow-hidden bg-[oklch(0.17_0.04_270)] p-4"
	style:background-image="radial-gradient(ellipse 120% 60% at 50% 110%, {sky.glow}, transparent 70%)"
>
	<div
		aria-hidden="true"
		class="pointer-events-none absolute -inset-6"
		style:transform="translate({tilt.current.x * -16}px, {tilt.current.y * -16}px)"
	>
		{#each stars as s, i (i)}
			<span
				class="star absolute rounded-full bg-white"
				style:left="{s.x}%"
				style:top="{s.y}%"
				style:width="{s.size}px"
				style:height="{s.size}px"
				style:animation-delay="{s.delay}s"
				style:animation-duration="{s.duration}s"
			></span>
		{/each}
		<span class="shooting absolute top-[12%] left-[70%] h-px w-24 bg-gradient-to-r from-white to-transparent"></span>

		<svg aria-hidden="true" class="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none">
			{#each links as [a, b], i (i)}
				<line
					x1={nodes[a][0]}
					y1={nodes[a][1]}
					x2={nodes[b][0]}
					y2={nodes[b][1]}
					stroke="white"
					stroke-opacity="0.12"
					stroke-dasharray="2 3"
					vector-effect="non-scaling-stroke"
				/>
			{/each}
		</svg>
		{#each nodes as [x, y], i (i)}
			<span
				class="absolute size-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_0_10px_2px_oklch(0.8_0.1_230/0.6)]"
				style:left="{x}%"
				style:top="{y}%"
			></span>
		{/each}
		{#each packets as p, i (i)}
			<span
				class="packet absolute size-[3px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-300"
				style:--x1="{p.from[0]}%"
				style:--y1="{p.from[1]}%"
				style:--x2="{p.to[0]}%"
				style:--y2="{p.to[1]}%"
				style:animation-duration="{p.duration}s"
				style:animation-delay="{p.delay}s"
			></span>
		{/each}
	</div>

	<div class="relative grid w-full max-w-sm grid-cols-1 gap-6 [@media(max-height:480px)]:gap-3">
		<div class="rise grid grid-cols-1 justify-items-center gap-3 text-center">
			<!-- dark lines on the night sky; plates take the sky's colour so they stay opaque without showing as boxes -->
			<div
				data-theme="dark"
				class="-my-6 w-[min(24rem,50svh)] max-w-full [@media(min-height:700px)]:-my-10 [@media(max-height:480px)]:hidden [--hairline-edge:#a3a6b4] [--hairline-hi:#f5f6fa] [--hairline-lo:#3b3e4c] [--hairline-mid:#666a7a] [--hairline-plate:oklch(0.17_0.04_270)]"
			>
				<HairlineFigure name="router" online={status && status === 'online'} class="w-full">
					{#snippet fallback()}
						<NyxLogo class="mx-auto size-16" />
					{/snippet}
				</HairlineFigure>
			</div>
			<div class="grid gap-1">
				<h1 class="text-2xl font-semibold tracking-tight text-white">{sky.greeting}</h1>
				<p class="text-sm text-white/65">{router ? `Sign in to ${router.hostname}` : 'Sign in to manage your router'}</p>
			</div>
		</div>

		<form bind:this={form} onsubmit={submit} class="rise grid gap-4 rounded-2xl border bg-card/95 p-4 sm:p-6 shadow-2xl backdrop-blur [animation-delay:120ms]">
			<div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
				<RouterIcon class="size-5 shrink-0 text-muted-foreground" />
				<div class="min-w-0 flex-1 text-sm">
					<div class="truncate font-medium">{router?.model ?? 'Your router'}</div>
					<div class="truncate text-xs text-muted-foreground">
						{router ? `${router.hostname} · ` : ''}{location.hostname}
					</div>
				</div>
				<Badge variant="outline" class="shrink-0 gap-1.5" aria-live="polite">
					<span class={['size-1.5 rounded-full', status ? STATUS[status].dot : 'bg-muted-foreground']}></span>
					{status ? STATUS[status].label : 'Checking'}
				</Badge>
			</div>
			<div class="grid gap-2">
				<Label for="password">Root password</Label>
				<InputGroup.Root class="pointer-coarse:h-11">
					<InputGroup.Addon><LockIcon /></InputGroup.Addon>
					<InputGroup.Input
						id="password"
						type={shown ? 'text' : 'password'}
						autocomplete="current-password"
						bind:ref={input}
						required
						bind:value={password}
						onkeydown={(e: KeyboardEvent) => (caps = e.getModifierState('CapsLock'))}
						onkeyup={(e: KeyboardEvent) => (caps = e.getModifierState('CapsLock'))}
					/>
					<InputGroup.Addon align="inline-end">
						<InputGroup.Button size="icon-xs" class="pointer-coarse:size-9" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onclick={() => (shown = !shown)}>
							{#if shown}<EyeOffIcon />{:else}<EyeIcon />{/if}
						</InputGroup.Button>
					</InputGroup.Addon>
				</InputGroup.Root>
				{#if caps}<p class="text-xs text-amber-600 dark:text-amber-400">Caps Lock is on.</p>{/if}
			</div>

			{#if error}
				<Alert variant="destructive" role="alert">
					<TriangleAlertIcon />
					<AlertDescription>{error}</AlertDescription>
				</Alert>
			{/if}

			<Button type="submit" class="w-full pointer-coarse:h-11" disabled={busy || !password}>
				{#if busy}<Spinner />Signing in{:else}Sign in{/if}
			</Button>
		</form>

		<p class="rise flex justify-center gap-2 text-xs text-white/45 [animation-delay:240ms]">
			{#if router}<span>{router.release}</span><span aria-hidden="true">·</span>{/if}<span>Nyx v{__NYX_VERSION__}</span>
		</p>
	</div>
</main>

<style>
	.star {
		opacity: 0.35;
		animation: twinkle ease-in-out infinite alternate;
	}
	@keyframes twinkle {
		to {
			opacity: 1;
		}
	}
	.shooting {
		opacity: 0;
		rotate: -25deg;
		animation: shoot 11s ease-in 3s infinite;
	}
	@keyframes shoot {
		0% {
			opacity: 0;
			translate: 0 0;
		}
		2% {
			opacity: 1;
		}
		7%,
		100% {
			opacity: 0;
			translate: -320px 150px;
		}
	}
	.packet {
		opacity: 0;
		animation: travel linear infinite;
	}
	@keyframes travel {
		from {
			left: var(--x1);
			top: var(--y1);
		}
		15%,
		85% {
			opacity: 1;
		}
		to {
			left: var(--x2);
			top: var(--y2);
			opacity: 0;
		}
	}
	.status-on {
		box-shadow: 0 0 6px var(--color-emerald-500);
	}
	.rise {
		animation: rise 600ms cubic-bezier(0.2, 0.8, 0.2, 1) both;
	}
	@keyframes rise {
		from {
			opacity: 0;
			translate: 0 14px;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.star,
		.shooting,
		.packet,
		.rise {
			animation: none;
		}
	}
</style>
