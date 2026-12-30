<script lang="ts">
	import ArrowDownIcon from '@lucide/svelte/icons/arrow-down';
	import ArrowUpIcon from '@lucide/svelte/icons/arrow-up';
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import LogInIcon from '@lucide/svelte/icons/log-in';
	import LogOutIcon from '@lucide/svelte/icons/log-out';
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import type { Component } from 'svelte';
	import { resolve } from '$app/paths';
	import { devices } from '$lib/api';
	import { buttonVariants } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Item from '$lib/components/ui/item';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { type EventKind, parseEvents } from '$lib/events';
	import { netName } from '$lib/names.svelte';
	import { poll } from '$lib/poll.svelte';
	import { systemLog } from '$lib/status';

	const events = poll(
		'Recent events',
		async () => {
			const [log, devs] = await Promise.all([systemLog(500), devices().catch(() => [])]);
			const names = new Map(devs.map((d) => [d.mac, d.name || d.mac]));
			return parseEvents(log, {
				dev: (mac) => names.get(mac.toLowerCase()) ?? mac,
				net: (n) => `${netName(n)} connection`
			});
		},
		15000,
		['net', 'wifi']
	);
	const ICON: Record<EventKind, { icon: Component; tone: string }> = {
		joined: { icon: LogInIcon, tone: 'text-emerald-500' },
		left: { icon: LogOutIcon, tone: 'text-muted-foreground' },
		up: { icon: ArrowUpIcon, tone: 'text-emerald-500' },
		down: { icon: ArrowDownIcon, tone: 'text-amber-500' },
		login: { icon: KeyRoundIcon, tone: 'text-sky-500' },
		warn: { icon: TriangleAlertIcon, tone: 'text-destructive' }
	};
	const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto', style: 'short' });
	const ago = (ms: number) => {
		const m = Math.round((ms - Date.now()) / 60000);
		return m > -60 ? rtf.format(m, 'minute') : m > -1440 ? rtf.format(Math.round(m / 60), 'hour') : new Date(ms).toLocaleDateString();
	};
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Recent events</Card.Title>
		<Card.Description>Devices joining and leaving, the internet going up or down, sign-ins.</Card.Description>
		<Card.Action>
			<a href={resolve('/log')} class={buttonVariants({ variant: 'ghost', size: 'sm' })}>Full log</a>
		</Card.Action>
	</Card.Header>
	<Card.Content>
		{#if !events.data}
			<Skeleton class="h-24 w-full" />
		{:else if !events.data.length}
			<p class="text-muted-foreground text-sm">Nothing notable in the log since the router started.</p>
		{:else}
			<Item.Group>
				{#each events.data as e (`${e.time}${e.text}`)}
					{@const I = ICON[e.kind]}
					<Item.Root size="xs" class="px-0">
						<Item.Media><I.icon class={`size-4 ${I.tone}`} /></Item.Media>
						<Item.Content><Item.Title class="font-normal">{e.text}</Item.Title></Item.Content>
						<Item.Actions><span class="text-muted-foreground text-xs">{ago(e.time)}</span></Item.Actions>
					</Item.Root>
				{/each}
			</Item.Group>
		{/if}
	</Card.Content>
</Card.Root>
