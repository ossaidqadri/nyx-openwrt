<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { applyPending, changes, refreshChanges } from '$lib/changes.svelte';
	import { Button } from '$lib/components/ui/button';
	import { discard } from '$lib/uci-write';

	let busy = $state(false);
	$effect(() => {
		refreshChanges();
	});

	async function run(fn: () => Promise<unknown>, ok: string) {
		busy = true;
		try {
			await fn();
			toast.success(ok);
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Failed');
		} finally {
			busy = false;
			await refreshChanges();
		}
	}
</script>

{#if changes.configs.length}
	<div class="flex items-center justify-between gap-3 border-b bg-muted px-4 py-2 text-sm">
		<span>Unapplied changes: <b>{changes.configs.join(', ')}</b></span>
		<span class="flex gap-2">
			<Button size="sm" variant="outline" disabled={busy} onclick={() => run(() => discard(changes.configs), 'Discarded')}>Discard</Button>
			<Button size="sm" disabled={busy} onclick={() => run(applyPending, 'Applied and confirmed')}>
				{busy ? 'Applying…' : 'Apply'}
			</Button>
		</span>
	</div>
{/if}
