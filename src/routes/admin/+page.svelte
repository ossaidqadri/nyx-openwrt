<script lang="ts">
	import KvCard from '$lib/components/kv-card.svelte';
	import { poll } from '$lib/poll.svelte';
	import { admin } from '$lib/system';

	const a = poll('Administration', admin, 60000);
</script>

<div class="grid gap-4 md:grid-cols-2">
	<KvCard title="SSH access" description="Dropbear" rows={a.data?.ssh} />
	<KvCard title="Web interface" description="uhttpd" rows={a.data?.web} />
</div>
