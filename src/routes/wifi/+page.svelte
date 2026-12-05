<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { type Radio, radios } from '$lib/api';
	import { refreshChanges } from '$lib/changes.svelte';
	import Confirm from '$lib/components/confirm.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import GuestCard from '$lib/components/guest-card.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import ScanJoin from '$lib/components/scan-join.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import WifiQrDialog from '$lib/components/wifi-qr-dialog.svelte';
	import WifiScheduleCard from '$lib/components/wifi-schedule-card.svelte';
	import WifiTuning from '$lib/components/wifi-tuning.svelte';
	import { securityLabel, securityOptions } from '$lib/labels';
	import { names, netName } from '$lib/names.svelte';
	import { pendingDelete } from '$lib/pending-delete.svelte';
	import { poll } from '$lib/poll.svelte';
	import { tag } from '$lib/raw.svelte';
	import { stage } from '$lib/stage';
	import type { AirNet } from '$lib/status';
	import { list as asList, isOn, uci } from '$lib/uci';
	import { deleteOption, deleteSection, setOptions } from '$lib/uci-write';
	import { addNetwork } from '$lib/wifi-write';

	const list = poll('Wi-Fi', radios, 10000);
	let shown = $state<Record<string, boolean>>({});
	let qr = $state<Radio | null>(null);
	let qrOpen = $state(false);

	const fields: FormField[] = [
		{ key: 'ssid', label: 'Network name (SSID)' },
		{
			key: 'encryption',
			label: 'Security',
			type: 'select',
			options: securityOptions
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
		{ key: 'txpower', label: 'Transmit power (dBm)', hint: 'Empty for the maximum the hardware allows' },
		{ key: 'enabled', label: 'Radio on', type: 'switch', hint: 'Turning a radio off drops every network on it' }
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
			txpower: String(s.v.txpower ?? ''),
			enabled: s.v.disabled !== '1'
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
			await setOptions('wireless', radioId, {
				channel: ch,
				disabled: v.enabled ? '0' : '1',
				...(v.htmode ? { htmode: String(v.htmode) } : {})
			});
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

	const del = pendingDelete();
	const delRadio = $derived(list.data?.find((r) => r.section === del.id));
	const askDelete = (r: Radio) => del.ask(r.section);
	async function removeNetwork() {
		const id = del.id;
		if (id) await stage(() => deleteSection('wireless', id)).catch(() => {});
	}

	let addOpen = $state(false);
	let addInitial = $state<Record<string, string | boolean>>({});
	let devices = $state<{ value: string; label: string }[]>([]);
	const addFields = $derived<FormField[]>([
		{ key: 'device', label: 'Radio', type: 'select', options: devices },
		{
			key: 'mode',
			label: 'Role',
			type: 'select',
			options: [
				{ value: 'ap', label: 'Access point (devices connect to this router)' },
				{ value: 'sta', label: 'Connect to another Wi-Fi (use it as the internet uplink)' }
			]
		},
		{ key: 'ssid', label: 'Network name (SSID)' },
		{ key: 'encryption', label: 'Security', type: 'select', options: securityOptions },
		{ key: 'key', label: 'Password', type: 'password', hint: 'At least 8 characters. Ignored for open networks.' },
		{
			key: 'network',
			label: 'Attach to network',
			type: 'select',
			options: Object.keys(names.net)
				.filter((n) => n !== 'loopback')
				.map((n) => ({ value: n, label: netName(n) })),
			hint: 'Normally Home network. Ignored when connecting to another Wi-Fi; an uplink is created for you'
		},
		{ key: 'enabled', label: 'Enabled', type: 'switch' }
	]);
	const radioLabel = (band: string) => (band === '5g' ? '5 GHz radio' : band === '2g' ? '2.4 GHz radio' : band === '6g' ? '6 GHz radio' : 'Radio');
	async function openAdd(preset: Record<string, string | boolean> = {}) {
		const all = await uci('wireless');
		devices = all.filter((s) => s.type === 'wifi-device').map((s) => ({ value: s.name, label: tag(radioLabel(String(s.v.band ?? s.v.hwmode ?? '')), s.name) }));
		addInitial = {
			device: devices[0]?.value ?? '',
			mode: 'ap',
			ssid: '',
			encryption: 'psk2',
			key: '',
			network: 'lan',
			enabled: true,
			...preset
		};
		addOpen = true;
	}
	async function saveAdd(v: Record<string, string | boolean>) {
		const ssid = String(v.ssid).trim();
		if (!ssid || ssid.length > 32 || (v.encryption !== 'none' && String(v.key).length < 8)) {
			toast.error('Enter a network name (up to 32 characters) and a password of at least 8 characters');
			throw new Error('invalid');
		}
		await stage(() =>
			addNetwork({
				device: String(v.device),
				mode: v.mode === 'sta' ? 'sta' : 'ap',
				ssid,
				encryption: String(v.encryption),
				key: String(v.key),
				network: String(v.network).trim() || 'lan',
				enabled: v.enabled === true
			})
		);
	}
	let scanOpen = $state(false);
	const joinFrom = (n: AirNet) => {
		openAdd({
			mode: 'sta',
			ssid: n.ssid,
			encryption: n.security,
			network: 'wwan',
			enabled: true
		});
	};
</script>

<div class="mb-4 flex justify-end gap-2">
	<Button size="sm" variant="outline" onclick={() => (scanOpen = true)}>Join a Wi-Fi network</Button>
	<Button size="sm" onclick={() => openAdd()}>Add network</Button>
</div>
<div class="grid gap-4 md:grid-cols-2">
	{#if !list.data}
		<Skeleton class="h-40" />
		<Skeleton class="h-40" />
	{:else}
		{#each list.data as r (r.dev)}
			<KvCard
				title={r.ssid || r.dev}
				rows={[
					['Channel', r.channel ?? ''],
					['Security', securityLabel(r.encryption)],
					...(r.clients !== undefined ? [['Clients', r.clients] as [string, number]] : []),
					...(r.signal ? [['Signal to the uplink', `${r.signal} dBm`] as [string, string]] : [])
				]}
			>
				{#snippet badges()}
					<Badge variant="secondary">{r.band}</Badge>
					<Badge variant="outline">{r.mode === 'AP' ? 'Access point' : 'Connects to another Wi-Fi'}</Badge>
				{/snippet}
				{#snippet extra()}
					{#if r.key}
						<div class="flex items-center justify-between gap-4 py-1 text-sm">
							<span class="text-muted-foreground">Password</span>
							<span class="flex items-center gap-2">
								<span class="font-mono">{shown[r.dev] ? r.key : '••••••••'}</span>
								<Button variant="ghost" size="sm" onclick={() => (shown[r.dev] = !shown[r.dev])}>
									{shown[r.dev] ? 'Hide' : 'Show'}
								</Button>
							</span>
						</div>
					{/if}
				{/snippet}
				{#snippet footer()}
					<Button variant="outline" size="sm" onclick={() => edit(r)}>Edit</Button>
					{#if r.mode === 'AP'}
						<Button variant="ghost" size="sm" onclick={() => { qr = r; qrOpen = true; }}>QR code</Button>
					{/if}
					<Button variant="ghost" size="sm" onclick={() => editRadio(r)}>Radio settings</Button>
					<Button variant="ghost" size="sm" onclick={() => askDelete(r)}>Remove</Button>
				{/snippet}
			</KvCard>
		{/each}
	{/if}
</div>

<WifiTuning />
<div class="mt-4 grid max-w-3xl gap-4"><GuestCard /><WifiScheduleCard /></div>

<WifiQrDialog bind:open={qrOpen} network={qr && { ssid: qr.ssid, encryption: qr.encryption, key: qr.key, hidden: qr.hidden }} />

<FormDialog bind:open title={`Edit ${editing?.ssid ?? ''}`} {fields} {initial} onsave={saveWifi} />
<FormDialog bind:open={radioOpen} title="Radio settings" fields={radioFields} initial={radioInitial} onsave={saveRadio} />
<FormDialog bind:open={addOpen} title="Add Wi-Fi network" fields={addFields} initial={addInitial} onsave={saveAdd} />
<ScanJoin bind:open={scanOpen} onpick={joinFrom} />
<Confirm
	bind:open={del.open}
	title={`Remove ${delRadio?.ssid || 'this network'}?`}
	description={delRadio?.mode === 'Uplink'
		? 'This is the uplink the router gets its internet through. Removing it can cut your connection; the apply rolls back if you lose the router.'
		: 'Devices on this network are disconnected. Staged until you press Apply.'}
	action="Remove"
	onconfirm={removeNetwork}
/>
