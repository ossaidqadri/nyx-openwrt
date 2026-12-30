<script lang="ts">
	import { uplink } from '$lib/api';
	import * as Alert from '$lib/components/ui/alert';
	import { classifyWan, wanNotice } from '$lib/connection';
	import { poll } from '$lib/poll.svelte';

	const up = poll('Uplink address', async () => ({ v: await uplink() }), 30000, ['net']);
	const notice = $derived(wanNotice(classifyWan(up.data?.v?.['ipv4-address']?.[0]?.address)));
</script>

{#if notice}
	<Alert.Root class="mb-4">
		<Alert.Title>{notice.title}</Alert.Title>
		<Alert.Description>{notice.text}</Alert.Description>
	</Alert.Root>
{/if}
