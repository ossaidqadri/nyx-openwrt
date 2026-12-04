<script lang="ts">
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import LockIcon from '@lucide/svelte/icons/lock';
	import RouterIcon from '@lucide/svelte/icons/router';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import { Alert, AlertDescription } from '$lib/components/ui/alert';
	import { Button } from '$lib/components/ui/button';
	import * as InputGroup from '$lib/components/ui/input-group';
	import { Label } from '$lib/components/ui/label';
	import { Spinner } from '$lib/components/ui/spinner';
	import { savedRouter } from '$lib/router-id';
	import { login, UbusError } from '$lib/ubus.svelte';
	import { prefersReducedMotion, Spring } from 'svelte/motion';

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
	class="relative grid min-h-svh place-items-center overflow-hidden bg-[oklch(0.17_0.04_270)] p-4"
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
	</div>

	<div class="relative grid w-full max-w-sm gap-6">
		<div class="rise grid justify-items-center gap-3 text-center">
			<svg
				viewBox="0 0 64 64"
				class="size-14 drop-shadow-[0_0_24px_oklch(0.75_0.12_230/0.45)]"
				role="img"
				aria-label="Nyx"
				style:transform="translate({tilt.current.x * 10}px, {tilt.current.y * 10}px)"
			>
				<rect width="64" height="64" rx="14" class="fill-white" />
				<path class="fill-[oklch(0.17_0.04_270)]" d="M40 14a20 20 0 1 0 10 34A16 16 0 0 1 40 14z" />
				<circle class="led fill-sky-400" cx="46" cy="22" r="4" />
			</svg>
			<div class="grid gap-1">
				<h1 class="text-2xl font-semibold tracking-tight text-white">
					{sky.greeting}
				</h1>
				<p class="text-sm text-white/65">{router ? `Sign in to ${router.hostname}` : 'Sign in to manage your router'}</p>
			</div>
		</div>

		<form bind:this={form} onsubmit={submit} class="rise grid gap-4 rounded-2xl border bg-card/95 p-6 shadow-2xl backdrop-blur [animation-delay:120ms]">
			{#if router}
				<div class="flex items-center gap-3 rounded-xl bg-muted/60 px-3 py-2">
					<RouterIcon class="size-5 shrink-0 text-muted-foreground" />
					<div class="min-w-0 text-sm">
						<div class="truncate font-medium">{router.model}</div>
						<div class="truncate text-xs text-muted-foreground">{router.hostname}</div>
					</div>
				</div>
			{/if}
			<div class="grid gap-2">
				<Label for="password">Root password</Label>
				<InputGroup.Root>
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
						<InputGroup.Button size="icon-xs" aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown} onclick={() => (shown = !shown)}>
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

			<Button type="submit" class="w-full" disabled={busy || !password}>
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
	.led {
		transform-origin: 46px 22px;
		animation: pulse 2.4s ease-in-out infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.45;
			scale: 0.8;
		}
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
		.led,
		.rise {
			animation: none;
		}
	}
</style>
