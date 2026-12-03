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

	let password = $state('');
	let shown = $state(false);
	let caps = $state(false);
	let error = $state('');
	let busy = $state(false);
	const router = savedRouter();
	let input = $state<HTMLInputElement | null>(null);
	$effect(() => input?.focus());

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
		} finally {
			busy = false;
		}
	}
</script>

<main class="grid min-h-svh place-items-center bg-[radial-gradient(ellipse_at_top,var(--muted),transparent_60%)] p-4">
	<div class="grid w-full max-w-sm gap-6">
		<div class="grid justify-items-center gap-3 text-center">
			<svg viewBox="0 0 64 64" class="size-14" role="img" aria-label="Nyx">
				<rect width="64" height="64" rx="14" class="fill-foreground" />
				<path class="fill-background" d="M40 14a20 20 0 1 0 10 34A16 16 0 0 1 40 14z" />
				<circle class="fill-sky-400" cx="46" cy="22" r="4" />
			</svg>
			<div class="grid gap-1">
				<h1 class="text-2xl font-semibold tracking-tight">Nyx</h1>
				<p class="text-sm text-muted-foreground">{router ? 'Sign in to continue' : 'Sign in to manage your router'}</p>
			</div>
		</div>

		<form onsubmit={submit} class="grid gap-4 rounded-2xl border bg-card p-6 shadow-sm">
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

		<p class="flex justify-center gap-2 text-xs text-muted-foreground">
			{#if router}<span>{router.release}</span><span aria-hidden="true">·</span>{/if}<span>Nyx v{__NYX_VERSION__}</span>
		</p>
	</div>
</main>
