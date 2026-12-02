<script lang="ts">
	import { board } from '$lib/api';
	import { poll } from '$lib/poll.svelte';

	const b = poll('Board', board, 3600000);
</script>

<div class="px-4 py-3">
	<div class="font-semibold">Nyx</div>
	<div class="truncate text-xs text-muted-foreground">{b.data?.hostname ?? ' '}</div>
</div>
