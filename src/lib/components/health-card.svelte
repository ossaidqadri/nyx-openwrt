<script lang="ts">
	import { services } from '$lib/api';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { type Facts, type FixOp, healthCheck } from '$lib/health';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { uci } from '$lib/uci';
	import { deleteOption, setOptions } from '$lib/uci-write';

	async function facts(): Promise<Facts> {
		const [firewall, wireless, rc, sqm] = await Promise.all([
			uci('firewall'),
			uci('wireless'),
			services().catch(() => []),
			uci('sqm').catch(() => [])
		]);
		return {
			firewall,
			wireless,
			zapret: rc.some((s) => s.name === 'zapret' && s.enabled),
			sqm: sqm.some((s) => s.type === 'queue' && s.v.enabled === '1')
		};
	}
	// The staged view is what uci.get returns, so a fix shows as done as soon as it is staged.
	const health = poll('Health check', async () => healthCheck(await facts()), 30000);

	const run = (ops: FixOp[]) =>
		stage(async () => {
			for (const o of ops) {
				if (o.set) await setOptions(o.config, o.section, o.set);
				for (const k of o.unset ?? []) await deleteOption(o.config, o.section, k);
			}
		});
</script>

<Card.Root class="mb-4">
	<Card.Header>
		<Card.Title>Settings check</Card.Title>
		<Card.Description>
			{health.data
				? health.data.length
					? `${health.data.length} thing${health.data.length === 1 ? '' : 's'} worth a look. A fix is staged first; nothing changes until you press Apply.`
					: 'No problems found in the settings Nyx checks.'
				: 'Looking at your settings…'}
		</Card.Description>
	</Card.Header>
	{#if health.data?.length}
		<Card.Content class="grid gap-3">
			{#each health.data as f (f.id)}
				<div class="flex items-start justify-between gap-3 border-t pt-3 first:border-t-0 first:pt-0">
					<div class="grid gap-1 text-sm">
						<span class="font-medium">{f.title}</span>
						<span class="text-muted-foreground">{f.detail}</span>
					</div>
					{#if f.fix}
						<Button size="sm" variant="outline" onclick={() => run(f.fix?.ops ?? [])}>{f.fix.label}</Button>
					{:else}
						<Badge variant="secondary">Needs you</Badge>
					{/if}
				</div>
			{/each}
		</Card.Content>
	{/if}
</Card.Root>
