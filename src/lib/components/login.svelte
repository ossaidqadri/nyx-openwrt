<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import { login } from '$lib/ubus.svelte';

	let password = $state('');
	let error = $state('');
	let busy = $state(false);

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		busy = true;
		error = '';
		try {
			await login(password);
		} catch {
			error = 'Wrong password or router unreachable.';
		} finally {
			busy = false;
			password = '';
		}
	}
</script>

<div class="grid min-h-svh place-items-center p-4">
	<Card.Root class="w-full max-w-sm">
		<Card.Header>
			<Card.Title>Nyx</Card.Title>
			<Card.Description>Sign in with the router root password.</Card.Description>
		</Card.Header>
		<form onsubmit={submit}>
			<Card.Content class="grid gap-2">
				<Label for="password">Password</Label>
				<Input id="password" type="password" autocomplete="current-password" bind:value={password} required />
				{#if error}<p class="text-sm text-destructive" role="alert">{error}</p>{/if}
			</Card.Content>
			<Card.Footer class="pt-4">
				<Button type="submit" class="w-full" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
			</Card.Footer>
		</form>
	</Card.Root>
</div>
