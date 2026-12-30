<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { type Device, devices } from '$lib/api';
	import DeviceDetails from '$lib/components/device-details.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Sheet from '$lib/components/ui/sheet';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import * as Table from '$lib/components/ui/table';
	import { pauseState, validTime, WEEKDAYS } from '$lib/pause';
	import {
		clearBedtime,
		pauseDevice,
		resumeDevice,
		routerOffset,
		setBedtime
	} from '$lib/pause-write';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { uci } from '$lib/uci';

	const list = poll('Devices', devices, 5000, ['wifi']);
	// The staged view, so a pause shows as set as soon as it is staged.
	const fw = poll('Firewall rules', () => uci('firewall'), SETTINGS_MS);
	const mbit = (kbit?: number) => (kbit ? `${Math.round(kbit / 1000)}` : '');
	// The offset barely changes; the clock itself ticks here so an expired pause shows as such on time.
	const offset = poll('Router clock', async () => ({ ms: await routerOffset() }), 300000);
	let tick = $state(Date.now());
	$effect(() => {
		const t = setInterval(() => (tick = Date.now()), 15000);
		return () => clearInterval(t);
	});
	const access = (mac: string) =>
		offset.data ? pauseState(fw.data ?? [], mac, new Date(tick + offset.data.ms)) : {};
	// Pause times are the router's wall clock kept in UTC fields, so show them as UTC.
	const at = (d: Date) =>
		d.toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

	let detail = $state<Device | null>(null);
	let sheet = $state(false);
	const show = (d: Device) => {
		detail = d;
		sheet = true;
	};
	let target = $state<Device | null>(null);
	let mode = $state<'pause' | 'bed'>('pause');
	let open = $state(false);
	const ask = (d: Device, m: 'pause' | 'bed') => {
		target = d;
		mode = m;
		open = true;
	};

	const pauseFields: FormField[] = [
		{
			key: 'minutes',
			label: 'Pause the internet for',
			type: 'select',
			options: [
				{ value: '30', label: '30 minutes' },
				{ value: '60', label: '1 hour' },
				{ value: '120', label: '2 hours' },
				{ value: '480', label: '8 hours' },
				{ value: 'forever', label: 'Until I resume it' }
			],
			hint: 'New connections are blocked at once. Ones already open, like a running video or game, keep going until they close or the device reconnects.'
		}
	];
	const bedFields: FormField[] = [
		{
			key: 'days',
			label: 'Days',
			type: 'multi',
			options: WEEKDAYS.map((d) => ({ value: d, label: d }))
		},
		{ key: 'start', label: 'Internet off from (24-hour, router time)', hint: 'For example 22:00' },
		{ key: 'stop', label: 'Back on at', hint: 'For example 07:00. May be the next morning.' }
	];
	const initial: Record<string, string> = $derived(
		mode === 'pause'
			? ({ minutes: '60' } as Record<string, string>)
			: {
					days: (target && access(target.mac).bedtime?.days.join(' ')) || WEEKDAYS.join(' '),
					start: (target && access(target.mac).bedtime?.start) || '22:00',
					stop: (target && access(target.mac).bedtime?.stop) || '07:00'
				}
	);

	async function save(v: Record<string, string | boolean>) {
		const d = target;
		if (!d) return;
		if (mode === 'pause') {
			const m = v.minutes === 'forever' ? null : Number(v.minutes);
			return stage(() => pauseDevice(d.mac, m));
		}
		const days = String(v.days).split(/\s+/).filter(Boolean);
		const start = String(v.start).trim();
		const stop = String(v.stop).trim();
		const bad = !days.length
			? 'Pick at least one day'
			: !validTime(start) || !validTime(stop)
				? 'Enter times like 22:00'
				: start === stop
					? 'Start and end must differ'
					: '';
		if (bad) {
			toast.error(bad);
			throw new Error(bad);
		}
		return stage(() => setBedtime(d.mac, days, start, stop));
	}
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
				<Table.Head>Internet access</Table.Head>
			</Table.Row>
		</Table.Header>
		<Table.Body>
			{#if !list.data}
				{#each [0, 1, 2] as i (i)}
					<Table.Row><Table.Cell colspan={7}><Skeleton class="h-5 w-full" /></Table.Cell></Table.Row>
				{/each}
			{:else}
				{#each list.data as d (d.mac)}
					{@const s = access(d.mac)}
					<Table.Row>
						<Table.Cell class="font-medium">
							<Button variant="link" class="h-auto p-0 font-medium" onclick={() => show(d)}>{d.name || 'Unknown device'}</Button>
						</Table.Cell>
						<Table.Cell>{d.ip}</Table.Cell>
						<Table.Cell class="font-mono text-xs">{d.mac}</Table.Cell>
						<Table.Cell>
							<Badge variant={d.band ? 'secondary' : 'outline'}>{d.band ?? 'Not on Wi-Fi'}</Badge>
						</Table.Cell>
						<Table.Cell class="text-right">{d.signal ?? ''}</Table.Cell>
						<Table.Cell class="text-right">{d.rx ? `${mbit(d.rx)} / ${mbit(d.tx)}` : ''}</Table.Cell>
						<Table.Cell>
							<div class="flex flex-wrap items-center gap-1">
								{#if s.pause === 'until-resumed' || (s.pause && s.pause !== 'expired')}
									<Badge variant="destructive">
										Paused{typeof s.pause === 'object' ? ` until ${at(s.pause.until)}` : ''}
									</Badge>
									<Button variant="ghost" size="sm" onclick={() => stage(() => resumeDevice(d.mac), 'Resume staged. Press Apply to make it live.')}>Resume</Button>
								{:else}
									<Button variant="ghost" size="sm" onclick={() => ask(d, 'pause')}>Pause</Button>
								{/if}
								{#if s.bedtime}
									<Badge variant="secondary">Off {s.bedtime.start} to {s.bedtime.stop}</Badge>
									<Button variant="ghost" size="sm" onclick={() => ask(d, 'bed')}>Change</Button>
									<Button variant="ghost" size="sm" onclick={() => stage(() => clearBedtime(d.mac), 'Bedtime removal staged. Press Apply to make it live.')}>Remove</Button>
								{:else}
									<Button variant="ghost" size="sm" onclick={() => ask(d, 'bed')}>Bedtime</Button>
								{/if}
							</div>
						</Table.Cell>
					</Table.Row>
				{/each}
			{/if}
		</Table.Body>
	</Table.Root>
</div>

<FormDialog
	bind:open
	title={`${mode === 'pause' ? 'Pause' : 'Bedtime for'} ${target?.name || target?.mac || ''}`}
	fields={mode === 'pause' ? pauseFields : bedFields}
	{initial}
	onsave={save}
/>

<Sheet.Root bind:open={sheet}>
	<Sheet.Content class="w-full overflow-y-auto sm:max-w-md">
		<Sheet.Header>
			<Sheet.Title>{detail?.name || 'Unknown device'}</Sheet.Title>
			<Sheet.Description>Live details, refreshed every few seconds while this is open.</Sheet.Description>
		</Sheet.Header>
		{#if detail && sheet}
			{@const d = detail}
			<DeviceDetails {d} onpause={() => ask(d, 'pause')} onbedtime={() => ask(d, 'bed')} />
		{/if}
	</Sheet.Content>
</Sheet.Root>
