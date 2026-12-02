<script lang="ts">
	import KvCard from '$lib/components/kv-card.svelte';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { bytes, duration } from '$lib/format';
	import { interfaces } from '$lib/network';
	import { poll } from '$lib/poll.svelte';

	const ifs = poll('Interfaces', interfaces, 5000);
</script>

<div class="grid gap-4 md:grid-cols-2">
	{#if !ifs.data}
		<Skeleton class="h-48" /><Skeleton class="h-48" />
	{:else}
		{#each ifs.data as i (i.name)}
			<KvCard
				title={i.name}
				description={`${i.proto} on ${i.device ?? 'no device'}`}
				rows={[
					['Status', i.up ? `Up for ${duration(i.uptime ?? 0)}` : 'Down'],
					['IPv4', i.ipv4.join(', ') || 'none'],
					['IPv6', i.ipv6.join(', ') || 'none'],
					['Gateway', i.gateway ?? ''],
					['DNS', i.dns.join(', ')],
					['Received', bytes(i.rx)],
					['Sent', bytes(i.tx)]
				]}
			/>
		{/each}
	{/if}
</div>
