<script lang="ts">
	import KvCard from '$lib/components/kv-card.svelte';
	import { poll } from '$lib/poll.svelte';
	import { systemInfo } from '$lib/system';

	const s = poll('System', systemInfo, 60000);
</script>

<div class="max-w-xl"><KvCard title="System" rows={s.data?.rows} /></div>
