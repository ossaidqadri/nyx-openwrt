<script lang="ts">
	import SearchIcon from '@lucide/svelte/icons/search';
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { Button } from '$lib/components/ui/button';
	import * as Command from '$lib/components/ui/command';
	import { leaves, navFor } from '$lib/nav';
	import { raw } from '$lib/raw.svelte';

	let open = $state(false);
	const go = (href: string) => {
		open = false;
		// shortcut: see app-sidebar.svelte, hrefs come from nav.ts.
		goto(resolve(href as '/'));
	};
	const onkey = (e: KeyboardEvent) => {
		if (e.key === 'k' && (e.metaKey || e.ctrlKey)) {
			e.preventDefault();
			open = !open;
		}
	};
</script>

<svelte:window onkeydown={onkey} />
<Button variant="outline" size="sm" class="text-muted-foreground" onclick={() => (open = true)} aria-label="Search pages">
	<SearchIcon />
	<span class="hidden sm:inline">Search pages</span>
	<kbd class="hidden rounded border px-1 text-xs sm:inline">⌘K</kbd>
</Button>
<Command.Dialog bind:open title="Search pages" description="Jump to any page">
	<Command.Input placeholder="Search pages…" />
	<Command.List>
		<Command.Empty>No page found.</Command.Empty>
		{#each navFor(raw.on) as g (g.group)}
			<Command.Group heading={g.group}>
				{#each g.items.flatMap(leaves) as l (l.href)}
					<Command.Item value={`${g.group} ${l.label}`} onSelect={() => go(l.href)}>
						<l.icon />
						{l.label}
					</Command.Item>
				{/each}
			</Command.Group>
		{/each}
	</Command.List>
</Command.Dialog>
