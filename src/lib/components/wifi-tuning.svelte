<script lang="ts">
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { poll } from '$lib/poll.svelte';
	import { tag } from '$lib/raw.svelte';
	import { stage } from '$lib/stage';
	import { radioFacts } from '$lib/status';
	import { deleteOption, setOptions } from '$lib/uci-write';
	import { type Finding, tune } from '$lib/wifi-tune';

	const facts = poll('Wi-Fi tuning', radioFacts, 30000);
	const label = (band: string) =>
		band === '5g' ? '5 GHz radio' : band === '2g' ? '2.4 GHz radio' : band === '6g' ? '6 GHz radio' : 'Radio';

	const apply = (section: string, f: Finding) =>
		stage(async () => {
			if (f.fix?.set) await setOptions('wireless', section, f.fix.set);
			for (const o of f.fix?.unset ?? []) await deleteOption('wireless', section, o).catch(() => {});
		}).catch(() => {});
</script>

<h2 class="mt-8 mb-1 font-medium">Wi-Fi tuning</h2>
<p class="mb-4 text-sm text-muted-foreground">
	Checks each radio against what the hardware supports. Changes are staged until you press Apply.
</p>
<div class="grid gap-4 md:grid-cols-2">
	{#if !facts.data}
		<Skeleton class="h-32" />
		<Skeleton class="h-32" />
	{:else}
		{#each facts.data as r (r.section)}
			{@const found = tune(r)}
			<Card.Root>
				<Card.Header>
					<Card.Title>{tag(label(r.band), r.section)}</Card.Title>
				</Card.Header>
				<Card.Content class="grid gap-3">
					{#each found as f (f.id)}
						<div class="grid gap-1 text-sm">
							<div class="flex items-center gap-2">
								<span class="font-medium">{f.title}</span>
								{#if f.kind === 'tradeoff'}<Badge variant="outline">Trade-off</Badge>{/if}
							</div>
							<p class="text-muted-foreground">{f.detail}</p>
							{#if f.fix}
								<div>
									<Button size="sm" variant="outline" onclick={() => apply(r.section, f)}>
										{f.fix.label}
									</Button>
								</div>
							{/if}
						</div>
					{:else}
						<p class="text-sm text-muted-foreground">
							Nothing to change. This radio already uses what it supports.
						</p>
					{/each}
				</Card.Content>
			</Card.Root>
		{/each}
	{/if}
</div>
