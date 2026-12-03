<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import { checkBackup, restoreBackup, uploadBackup } from '$lib/restore';
	import { downloadBackup, reboot } from '$lib/write';

	let busy = $state(false);
	let saved = $state(false); // restore stays locked until the current settings were downloaded
	let file = $state<File | null>(null);
	let confirmOpen = $state(false);
	let rebooting = $state(false);

	async function go() {
		busy = true;
		try {
			await downloadBackup();
			saved = true;
		} catch {
			toast.error('Backup failed (is the read permission file installed?)');
		} finally {
			busy = false;
		}
	}
	async function prepare() {
		if (!file) return;
		busy = true;
		try {
			await uploadBackup(file);
			const problem = await checkBackup();
			if (problem) toast.error(problem);
			else confirmOpen = true;
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Upload failed (is the write permission file installed?)');
		} finally {
			busy = false;
		}
	}
	async function restore() {
		try {
			await restoreBackup();
			rebooting = true;
			await reboot();
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Restore failed');
		}
	}
</script>

<div class="grid max-w-xl gap-3">
	<Card.Root>
		<Card.Header>
			<Card.Title>Configuration backup</Card.Title>
			<Card.Description>Downloads your settings as a .tar.gz file. It does not change the router.</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-3 text-sm">
			<p>The file holds your Wi-Fi passwords, the root password hash and SSH keys. Keep it private.</p>
			<div><Button disabled={busy} onclick={go}>Download backup</Button></div>
		</Card.Content>
	</Card.Root>
	<Card.Root>
		<Card.Header>
			<Card.Title>Restore a backup</Card.Title>
			<Card.Description>Replaces the router's settings with a backup file, then restarts it.</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-3 text-sm">
			{#if rebooting}
				<p>Restoring… the router is restarting. Reload this page in a minute; if the address changed, use the one in the backup.</p>
			{:else}
				<p class="text-muted-foreground">
					Use a backup from this router. A backup with other network settings can make the router unreachable; LuCI at /cgi-bin/luci is the way back in. Download the current settings first: restore unlocks after that.
				</p>
				<Input type="file" accept=".tar.gz,.tgz,application/gzip" disabled={!saved || busy} onchange={(e) => (file = e.currentTarget.files?.[0] ?? null)} />
				<div><Button variant="destructive" disabled={!saved || !file || busy} onclick={prepare}>Restore and restart</Button></div>
			{/if}
			<p class="text-xs text-muted-foreground">Flashing firmware is not offered here on purpose: a bad image can leave the router unusable.</p>
		</Card.Content>
	</Card.Root>
</div>
<Confirm
	bind:open={confirmOpen}
	title="Restore this backup and restart?"
	description="All current settings are replaced and the router restarts. Make sure the backup is from this router."
	action="Restore"
	onconfirm={restore}
/>
