<script lang="ts">
	import { radios } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { poll } from '$lib/poll.svelte';

	const list = poll('Wi-Fi', radios, 10000);
	let shown = $state<Record<string, boolean>>({});
</script>

<div class="grid gap-4 md:grid-cols-2">
	{#if !list.data}
		<Skeleton class="h-40" />
		<Skeleton class="h-40" />
	{:else}
		{#each list.data as r (r.dev)}
			<Card.Root>
				<Card.Header>
					<Card.Title>{r.ssid || r.dev}</Card.Title>
					<Card.Description class="flex gap-2">
						<Badge variant="secondary">{r.band}</Badge>
						<Badge variant="outline">{r.mode}</Badge>
					</Card.Description>
				</Card.Header>
				<Card.Content class="grid gap-1 text-sm">
					<div class="flex justify-between"><span class="text-muted-foreground">Channel</span>{r.channel ?? ''}</div>
					<div class="flex justify-between"><span class="text-muted-foreground">Encryption</span>{r.encryption}</div>
					{#if r.clients !== undefined}
						<div class="flex justify-between"><span class="text-muted-foreground">Clients</span>{r.clients}</div>
					{/if}
					{#if r.signal}
						<div class="flex justify-between"><span class="text-muted-foreground">Link signal</span>{r.signal} dBm</div>
					{/if}
					{#if r.key}
						<div class="flex items-center justify-between">
							<span class="text-muted-foreground">Password</span>
							<span class="flex items-center gap-2">
								<span class="font-mono">{shown[r.dev] ? r.key : '••••••••'}</span>
								<Button variant="ghost" size="sm" onclick={() => (shown[r.dev] = !shown[r.dev])}>
									{shown[r.dev] ? 'Hide' : 'Show'}
								</Button>
							</span>
						</div>
					{/if}
				</Card.Content>
			</Card.Root>
		{/each}
	{/if}
</div>

