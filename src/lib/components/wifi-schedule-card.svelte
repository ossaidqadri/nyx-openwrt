<script lang="ts">
	import { toast } from 'svelte-sonner';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { validTime, WEEKDAYS } from '$lib/pause';
	import { poll } from '$lib/poll.svelte';
	import { call } from '$lib/ubus.svelte';
	import { uci } from '$lib/uci';
	import { busyRadios, readSchedule, type Schedule, withSchedule } from '$lib/wifi-schedule';
	import { serviceAction, writeFile } from '$lib/write';

	const CRONTAB = '/etc/crontabs/root';
	const data = poll(
		'Wi-Fi schedule',
		async () => {
			const [w, tab] = await Promise.all([
				uci('wireless'),
				call<{ data: string }>('file', 'read', { path: CRONTAB }).then((r) => r.data).catch(() => '')
			]);
			const band = (b: unknown) => (b === '2g' ? '2.4 GHz' : b === '5g' ? '5 GHz' : b === '6g' ? '6 GHz' : String(b ?? ''));
			return {
				tab,
				schedule: readSchedule(tab),
				busy: busyRadios(w),
				radios: w.filter((s) => s.type === 'wifi-device').map((s) => ({ id: s.name, label: band(s.v.band) || s.name }))
			};
		},
		60000
	);
	const free = $derived((data.data?.radios ?? []).filter((r) => !data.data?.busy.has(r.id)));
	const label = (id: string) => data.data?.radios.find((r) => r.id === id)?.label ?? id;

	let open = $state(false);
	const fields = $derived<FormField[]>([
		{ key: 'radios', label: 'Wi-Fi to turn off', type: 'multi', options: free.map((r) => ({ value: r.id, label: r.label })) },
		{ key: 'days', label: 'Nights', type: 'multi', options: WEEKDAYS.map((d) => ({ value: d, label: d })) },
		{ key: 'off', label: 'Off at (24-hour, router time)', hint: 'For example 23:00' },
		{ key: 'on', label: 'Back on at', hint: 'For example 07:00. An earlier time means the next morning.' }
	]);

	async function write(s: Schedule | null) {
		await writeFile(CRONTAB, withSchedule(data.data?.tab ?? '', s));
		await serviceAction('cron', 'restart');
		data.refresh();
		toast.success(s ? 'Wi-Fi schedule saved' : 'Wi-Fi schedule removed');
	}
	async function save(v: Record<string, string | boolean>) {
		const s: Schedule = {
			radios: String(v.radios).split(/\s+/).filter(Boolean),
			days: String(v.days).split(/\s+/).filter(Boolean),
			off: String(v.off).trim(),
			on: String(v.on).trim()
		};
		if (!s.radios.length || !s.days.length || !validTime(s.off) || !validTime(s.on) || s.off === s.on) {
			toast.error('Pick the Wi-Fi, the nights, and two different times like 23:00 and 07:00');
			throw new Error('invalid');
		}
		await write(s);
	}
	const s = $derived(data.data?.schedule);
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>Wi-Fi schedule</Card.Title>
		<Card.Description>
			Turn Wi-Fi off at night and back on in the morning. Cable devices are not affected. Saved straight to
			the router's scheduled tasks, no Apply needed.
			{#each [...(data.data?.busy ?? [])] as [id, why] (id)}
				<span class="block">{label(id)} stays on: {why}.</span>
			{/each}
		</Card.Description>
		<Card.Action>
			{#if s}<Badge>{s.radios.map(label).join(', ')} off {s.off} to {s.on}</Badge>{:else}<Badge variant="outline">Off</Badge>{/if}
		</Card.Action>
	</Card.Header>
	<Card.Footer class="gap-2">
		<Button size="sm" disabled={!free.length} onclick={() => (open = true)}>{s ? 'Change' : 'Set a schedule'}</Button>
		{#if s}<Button size="sm" variant="ghost" onclick={() => write(null)}>Remove</Button>{/if}
	</Card.Footer>
</Card.Root>

<FormDialog
	bind:open
	title="Wi-Fi schedule"
	{fields}
	initial={{
		radios: (s?.radios ?? free.map((r) => r.id)).join(' '),
		days: (s?.days ?? [...WEEKDAYS]).join(' '),
		off: s?.off ?? '23:00',
		on: s?.on ?? '07:00'
	}}
	onsave={save}
	saveLabel="Save"
/>
