<script lang="ts">
	import { onDestroy, onMount } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Textarea } from '$lib/components/ui/textarea';
	import { applyRules, checkRules, confirmRules, readRules, revertRules } from '$lib/custom-rules';

	const SECONDS = 60;
	let saved = $state('');
	let text = $state('');
	let error = $state<string | null>(null);
	let busy = $state(false);
	let left = $state(0); // seconds until the router undoes an unconfirmed apply
	let timer: ReturnType<typeof setInterval> | undefined;

	onMount(async () => {
		saved = text = await readRules();
	});
	onDestroy(() => clearInterval(timer));

	const dirty = $derived(text !== saved);
	async function run(fn: () => Promise<void>) {
		busy = true;
		try {
			await fn();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Failed (is the write permission file installed?)');
		} finally {
			busy = false;
		}
	}
	const check = () =>
		run(async () => {
			error = await checkRules(text);
			if (!error) toast.success('Rules are valid');
		});
	const apply = () =>
		run(async () => {
			error = await applyRules(text, SECONDS);
			if (error) return;
			left = SECONDS;
			clearInterval(timer);
			timer = setInterval(() => {
				left -= 1;
				if (left <= 0) {
					clearInterval(timer);
					readRules().then((t) => (saved = text = t)); // the router undid it
					toast.info('Not confirmed in time: the previous rules are back');
				}
			}, 1000);
		});
	const keep = () =>
		run(async () => {
			await confirmRules();
			clearInterval(timer);
			left = 0;
			saved = text;
			toast.success('Rules kept');
		});
	const undo = () =>
		run(async () => {
			await revertRules();
			clearInterval(timer);
			left = 0;
			saved = text = await readRules();
		});
</script>

<div class="grid max-w-3xl gap-3">
	{#if left > 0}
		<Card.Root class="border-amber-500">
			<Card.Content class="flex flex-wrap items-center justify-between gap-2 pt-6 text-sm">
				<span>Rules are live. If you can still reach the router, keep them. Undo in {left} s.</span>
				<span class="flex gap-2">
					<Button size="sm" disabled={busy} onclick={keep}>Keep</Button>
					<Button size="sm" variant="outline" disabled={busy} onclick={undo}>Undo now</Button>
				</span>
			</Card.Content>
		</Card.Root>
	{/if}
	<Card.Root>
		<Card.Header>
			<Card.Title>Custom firewall rules</Card.Title>
			<Card.Description>
				nftables rules added to the router's firewall table. Check tests them with the firewall itself; Apply loads them and undoes itself after {SECONDS} seconds unless you press Keep.
			</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-3">
			<Textarea
				bind:value={text}
				rows={16}
				spellcheck="false"
				class="font-mono text-xs"
				placeholder={'chain user_pre_input {\n\ttype filter hook input priority -1; policy accept;\n}'}
			/>
			{#if error}<pre class="overflow-auto rounded bg-destructive/10 p-2 text-xs text-destructive">{error}</pre>{/if}
			<div class="flex gap-2">
				<Button variant="outline" disabled={busy || left > 0} onclick={check}>Check</Button>
				<Button disabled={busy || !dirty || left > 0} onclick={apply}>Apply</Button>
			</div>
			<p class="text-xs text-muted-foreground">
				Saved in /etc/nftables.d/30-nyx-custom.nft and kept in backups. A wrong rule can lock you out: if it does, wait the {SECONDS} seconds and the old rules return.
			</p>
		</Card.Content>
	</Card.Root>
</div>
