<script lang="ts">
	import { board } from '$lib/api';
	import NyxLogo from '$lib/components/nyx-logo.svelte';
	import { poll } from '$lib/poll.svelte';
	import { saveRouter } from '$lib/router-id';

	const b = poll('Board', board, 3600000);
	$effect(() => {
		if (b.data) saveRouter(b.data);
	});
</script>

<div class="flex items-center gap-2.5 px-2 py-2">
	<NyxLogo class="size-8 shrink-0" />
	<div class="min-w-0 group-data-[collapsible=icon]:hidden">
		<div class="leading-tight font-semibold">Nyx</div>
		<div class="truncate text-xs text-muted-foreground">{b.data?.hostname ?? ' '}</div>
	</div>
</div>
