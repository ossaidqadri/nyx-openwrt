<script lang="ts">
	import { board } from '$lib/api';
	import { poll } from '$lib/poll.svelte';
	import { saveRouter } from '$lib/router-id';

	const b = poll('Board', board, 3600000);
	$effect(() => {
		if (b.data) saveRouter(b.data);
	});
</script>

<div class="px-4 py-3">
	<div class="font-semibold">Nyx</div>
	<div class="truncate text-xs text-muted-foreground">{b.data?.hostname ?? ' '}</div>
</div>
