<script lang="ts">
	import { page } from '$app/state';
	import { board } from '$lib/api';
	import { titles } from '$lib/nav';
	import { poll } from '$lib/poll.svelte';

	const b = poll('Board', board, 3600000);
</script>

<svelte:head>
	<title>{[titles[page.route.id ?? ''], b.data?.hostname, 'Nyx'].filter(Boolean).join(' · ')}</title>
</svelte:head>
