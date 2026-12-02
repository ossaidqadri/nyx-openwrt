<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { systemInfo } from '$lib/system';
	import { reboot } from '$lib/write';

	const s = poll('System', systemInfo, 60000);
	let open = $state(false);
	async function run() {
		try {
			await reboot();
			toast.success('Rebooting. The UI reconnects when the router is back.');
		} catch {
			toast.error('Reboot failed (write access not installed?)');
		}
	}
</script>

<div class="grid max-w-xl gap-4">
	<KvCard title="System" rows={s.data?.rows} />
	<div><Button variant="destructive" onclick={() => (open = true)}>Reboot</Button></div>
</div>

<Confirm
	bind:open
	title="Reboot the router?"
	description="Everything on the network goes offline for about a minute."
	action="Reboot"
	onconfirm={run}
/>
