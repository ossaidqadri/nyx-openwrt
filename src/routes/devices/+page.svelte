<script lang="ts">
	import { devices } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import * as Table from '$lib/components/ui/table';
	import { poll } from '$lib/poll.svelte';

	const list = poll('Devices', devices);
	const mbit = (kbit?: number) => (kbit ? `${Math.round(kbit / 1000)}` : '');
</script>

<div class="overflow-x-auto">
	<Table.Root>
		<Table.Header>
			<Table.Row>
				<Table.Head>Name</Table.Head>
				<Table.Head>IP</Table.Head>
				<Table.Head>MAC</Table.Head>
				<Table.Head>Link</Table.Head>
				<Table.Head class="text-right">Signal (dBm)</Table.Head>
				<Table.Head class="text-right">Speed from / to device (Mbit/s)</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#if !list.data}
				{#each [0, 1, 2] as i (i)}
					<Table.Row><Table.Cell colspan={6}><Skeleton class="h-5 w-full" /></Table.Cell></Table.Row>
				{/each}
			{:else}
				{#each list.data as d (d.mac)}
					<Table.Row>
						<Table.Cell class="font-medium">{d.name || 'Unknown device'}</Table.Cell>
						<Table.Cell>{d.ip}</Table.Cell>
						<Table.Cell class="font-mono text-xs">{d.mac}</Table.Cell>
						<Table.Cell>
							<Badge variant={d.band ? 'secondary' : 'outline'}>{d.band ?? 'Not on Wi-Fi'}</Badge>
						</Table.Cell>
						<Table.Cell class="text-right">{d.signal ?? ''}</Table.Cell>
						<Table.Cell class="text-right">{d.rx ? `${mbit(d.rx)} / ${mbit(d.tx)}` : ''}</Table.Cell>
					</Table.Row>
				{/each}
			{/if}
		</Table.Body>
	</Table.Root>
</div>

