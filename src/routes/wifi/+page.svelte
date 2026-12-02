<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { type Radio, radios } from '$lib/api';
	import { refreshChanges } from '$lib/changes.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { list as asList, isOn, uci } from '$lib/uci';
	import { deleteOption, setOptions } from '$lib/uci-write';

	const list = poll('Wi-Fi', radios, 10000);
	let shown = $state<Record<string, boolean>>({});

	const fields: FormField[] = [
		{ key: 'ssid', label: 'Network name (SSID)' },
		{
			key: 'encryption',
			label: 'Security',
			type: 'select',
			options: [
				{ value: 'sae-mixed', label: 'WPA2/WPA3' },
				{ value: 'sae', label: 'WPA3' },
				{ value: 'psk2', label: 'WPA2' },
				{ value: 'none', label: 'None (open)' }
			]
		},
		{ key: 'key', label: 'Password', type: 'password', hint: 'At least 8 characters. Ignored for open networks.' },
		{
			key: 'ieee80211w',
			label: 'Management frame protection (802.11w)',
			type: 'select',
			options: [
				{ value: '', label: 'Default' },
				{ value: '0', label: 'Disabled' },
				{ value: '1', label: 'Optional' },
				{ value: '2', label: 'Required' }
			]
		},
		{
			key: 'macfilter',
			label: 'MAC address filter',
			type: 'select',
			options: [
				{ value: 'disable', label: 'Off' },
				{ value: 'allow', label: 'Allow only listed' },
				{ value: 'deny', label: 'Allow all except listed' }
			]
		},
		{ key: 'maclist', label: 'Filtered MAC addresses', hint: 'Separated by spaces' },
		{ key: 'hidden', label: 'Hide network name', type: 'switch' },
		{ key: 'isolate', label: 'Isolate clients', type: 'switch', hint: 'Clients cannot talk to each other' },
		{ key: 'enabled', label: 'Enabled', type: 'switch' }
	];
	const radioFields: FormField[] = [
		{ key: 'channel', label: 'Channel', hint: 'auto, or a channel number' },
		{ key: 'htmode', label: 'Channel width', hint: 'For example HT20, HT40, VHT80' },
		{ key: 'txpower', label: 'Transmit power (dBm)', hint: 'Empty for the maximum the hardware allows' }
	];
	let radioOpen = $state(false);
	let radioId = $state('');
	let radioInitial = $state<Record<string, string | boolean>>({});
	async function editRadio(r: Radio) {
		const all = await uci('wireless');
		const dev = all.find((x) => x.name === r.section)?.v.device;
		const s = all.find((x) => x.name === dev);
		if (!s) return toast.error('Could not find the radio section');
		radioId = s.name;
		radioInitial = {
			channel: String(s.v.channel ?? 'auto'),
			htmode: String(s.v.htmode ?? ''),
			txpower: String(s.v.txpower ?? '')
		};
		radioOpen = true;
	}
	async function saveRadio(v: Record<string, string | boolean>) {
		const ch = String(v.channel).trim() || 'auto';
		if (ch !== 'auto' && !/^\d{1,3}$/.test(ch)) {
			toast.error('Channel must be auto or a number');
			throw new Error('invalid');
		}
		await stage(async () => {
			await setOptions('wireless', radioId, { channel: ch, ...(v.htmode ? { htmode: String(v.htmode) } : {}) });
			if (v.txpower) await setOptions('wireless', radioId, { txpower: String(v.txpower) });
			else await deleteOption('wireless', radioId, 'txpower').catch(() => {});
		});
	}
	let editing = $state<Radio | null>(null);
	let open = $state(false);
	let initial = $state<Record<string, string | boolean>>({});

	async function edit(r: Radio) {
		const s = (await uci('wireless')).find((x) => x.name === r.section);
		initial = {
			ssid: String(s?.v.ssid ?? r.ssid),
			encryption: String(s?.v.encryption ?? 'none'),
			key: String(s?.v.key ?? ''),
			ieee80211w: String(s?.v.ieee80211w ?? ''),
			macfilter: String(s?.v.macfilter ?? 'disable'),
			maclist: asList(s?.v.maclist).join(' '),
			hidden: isOn(s?.v.hidden),
			isolate: isOn(s?.v.isolate),
			enabled: s?.v.disabled !== '1'
		};
		editing = r;
		open = true;
	}
	async function saveWifi(v: Record<string, string | boolean>) {
		if (!editing) return;
		const key = String(v.key);
		if (v.encryption !== 'none' && key.length < 8) {
			toast.error('Password must be at least 8 characters');
			throw new Error('invalid');
		}
		try {
			await setOptions('wireless', editing.section, {
				ssid: String(v.ssid),
				encryption: String(v.encryption),
				...(v.encryption === 'none' ? {} : { key }),
				hidden: v.hidden ? '1' : '0',
				isolate: v.isolate ? '1' : '0',
				disabled: v.enabled ? '0' : '1'
			});
			if (v.encryption === 'none') await deleteOption('wireless', editing.section, 'key');
			await setOptions('wireless', editing.section, { macfilter: String(v.macfilter) });
			const macs = String(v.maclist).trim().split(/\s+/).filter(Boolean);
			if (macs.length) await setOptions('wireless', editing.section, { maclist: macs });
			else await deleteOption('wireless', editing.section, 'maclist').catch(() => {});
			if (v.ieee80211w) await setOptions('wireless', editing.section, { ieee80211w: String(v.ieee80211w) });
			else await deleteOption('wireless', editing.section, 'ieee80211w').catch(() => {});
			await refreshChanges();
			toast.success('Staged. Press Apply in the banner to make it live.');
		} catch (e) {
			if (!(e instanceof Error && e.message === 'invalid')) toast.error('Write denied (write access not installed?)');
			throw e;
		}
	}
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
				<Card.Footer class="gap-2">
					<Button variant="outline" size="sm" onclick={() => edit(r)}>Edit</Button>
					<Button variant="ghost" size="sm" onclick={() => editRadio(r)}>Radio settings</Button>
				</Card.Footer>
			</Card.Root>
		{/each}
	{/if}
</div>

<FormDialog bind:open title={`Edit ${editing?.ssid ?? ''}`} {fields} {initial} onsave={saveWifi} />
<FormDialog bind:open={radioOpen} title="Radio settings" fields={radioFields} initial={radioInitial} onsave={saveRadio} />
