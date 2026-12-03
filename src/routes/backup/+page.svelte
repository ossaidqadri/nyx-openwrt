<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { downloadBackup } from '$lib/write';

	let busy = $state(false);
	async function go() {
		busy = true;
		try {
			await downloadBackup();
		} catch {
			toast.error('Backup failed (is the read permission file installed?)');
		} finally {
			busy = false;
		}
	}
</script>

<Card.Root class="max-w-xl">
	<Card.Header>
		<Card.Title>Configuration backup</Card.Title>
		<Card.Description>Downloads your settings as a .tar.gz file. It does not change the router.</Card.Description>
	</Card.Header>
	<Card.Content class="grid gap-3 text-sm">
		<p>
			The file holds your Wi-Fi passwords, the root password hash and SSH keys. Keep it private.
		</p>
		<p class="text-muted-foreground">
			Restoring a backup and flashing firmware are not offered here on purpose: a bad restore or image can leave the router unusable.
		</p>
		<div><Button disabled={busy} onclick={go}>Download backup</Button></div>
	</Card.Content>
</Card.Root>
