<script lang="ts">
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import ArrowRightIcon from '@lucide/svelte/icons/arrow-right';
	import Building2Icon from '@lucide/svelte/icons/building-2';
	import CableIcon from '@lucide/svelte/icons/cable';
	import CheckIcon from '@lucide/svelte/icons/check';
	import CircleCheckIcon from '@lucide/svelte/icons/circle-check';
	import EthernetPortIcon from '@lucide/svelte/icons/ethernet-port';
	import EyeIcon from '@lucide/svelte/icons/eye';
	import EyeOffIcon from '@lucide/svelte/icons/eye-off';
	import InfoIcon from '@lucide/svelte/icons/info';
	import KeyRoundIcon from '@lucide/svelte/icons/key-round';
	import MapPinIcon from '@lucide/svelte/icons/map-pin';
	import MonitorSmartphoneIcon from '@lucide/svelte/icons/monitor-smartphone';
	import RouterIcon from '@lucide/svelte/icons/router';
	
	import TriangleAlertIcon from '@lucide/svelte/icons/triangle-alert';
	import WifiIcon from '@lucide/svelte/icons/wifi';
	import { tick } from 'svelte';
	import { toast } from 'svelte-sonner';
	import { board, uplink } from '$lib/api';
	import { applyPending, changes, refreshChanges } from '$lib/changes.svelte';
	import ScanJoin from '$lib/components/scan-join.svelte';
	import * as Alert from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import * as Field from '$lib/components/ui/field';
	import * as InputGroup from '$lib/components/ui/input-group';
	import { Progress } from '$lib/components/ui/progress';
	import * as RadioGroup from '$lib/components/ui/radio-group';
	import { Skeleton } from '$lib/components/ui/skeleton';
	import { Spinner } from '$lib/components/ui/spinner';
	import WifiQr from '$lib/components/wifi-qr.svelte';
	import { useWifiUplink, useWired, type WiredProto, wiredProblem } from '$lib/internet';
	import { interfaces, wanCarrier } from '$lib/network';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import type { AirNet } from '$lib/status';
	import { routerStatus } from '$lib/ubus.svelte';
	import { list, ofType, type Section, uci } from '$lib/uci';
	import { discard, setOptions } from '$lib/uci-write';
	import { radioForBand, setUplinkNetwork } from '$lib/wifi-write';

	type Method = WiredProto | 'wifi';
	const methods = [
		{ id: 'dhcp', icon: CableIcon, title: 'Cable, automatic', text: 'Modem or ISP cable in the WAN port; the address arrives by itself. The usual choice.', from: EthernetPortIcon, fromLabel: 'Modem' },
		{ id: 'pppoe', icon: KeyRoundIcon, title: 'PPPoE', text: 'Your provider gave you a username and password.', from: Building2Icon, fromLabel: 'Provider' },
		{ id: 'static', icon: MapPinIcon, title: 'Cable, fixed address', text: 'Your provider gave you an address, gateway and DNS.', from: Building2Icon, fromLabel: 'Provider' },
		{ id: 'wifi', icon: WifiIcon, title: 'Another router over Wi-Fi', text: 'Join a nearby network as the internet source, with no cable.', from: RouterIcon, fromLabel: 'Other router' }
	] as const;
	const steps = [
		{ title: 'Connection', text: 'How does this router reach the internet?' },
		{ title: 'Details', text: '' },
		{ title: 'Your Wi-Fi', text: 'The name and password your phones and laptops use, on every band.' },
		{ title: 'Review', text: 'Check it over, then apply.' },
		{ title: 'Ready to apply', text: '' }
	];
	const wiredFields: Record<WiredProto, { key: string; label: string; type?: string; hint?: string; auto?: string }[]> = {
		dhcp: [{ key: 'hostname', label: 'Hostname to send', hint: 'Optional. Some providers ask for it.' }],
		pppoe: [
			{ key: 'username', label: 'Username', auto: 'username' },
			{ key: 'password', label: 'Password', type: 'password', auto: 'current-password' }
		],
		static: [
			{ key: 'ipaddr', label: 'IPv4 address', hint: 'With the prefix, for example 203.0.113.9/24' },
			{ key: 'gateway', label: 'Gateway' },
			{ key: 'dns', label: 'DNS servers', hint: 'Optional, separated by spaces' }
		]
	};

	const brd = poll('Board', board, 3600000);
	let check = $state(0);
	let cable = $state<boolean | null>(null);
	let applying = $state(false);
	let applied = $state(false);
	let step = $state(0);
	let method = $state<Method | ''>('');
	let inUse = $state<Method | ''>('');
	let v = $state<Record<string, string>>({});
	let joined = $state<{ ssid: string; encryption: string; key: string; band: number } | null>(null);
	let scanOpen = $state(false);
	let wssid = $state('');
	let wkey = $state('');
	let skipWifi = $state(false);
	let busy = $state(false);
	let error = $state<{ key: string; message: string } | null>(null);
	let shown = $state<Record<string, boolean>>({});
	let heading = $state<HTMLElement | null>(null);
	let net: Section[] = [];
	let aps = $state<Section[]>([]);
	let sta: Section | undefined;
	let staBand = 2;

	// Start from what the router runs now, so the fields hold real values instead of blanks.
	async function load() {
		skipWifi = false;
		applied = false;
		wanCarrier().then((c) => (cable = c), () => (cable = null));
		const [n, w, ifs] = await Promise.all([uci('network'), uci('wireless'), interfaces()]).catch(
			() => [[], [], []] as [Section[], Section[], Awaited<ReturnType<typeof interfaces>>]
		); // unreadable: the cards still show, just without prefill
		net = n;
		aps = ofType(w, 'wifi-iface').filter((s) => s.v.mode === 'ap' && list(s.v.network).includes('lan') && s.v.multi_ap !== '1');
		sta = ofType(w, 'wifi-iface').find((s) => s.v.mode === 'sta' && s.v.disabled !== '1');
		staBand = w.find((s) => s.name === sta?.v.device)?.v.band === '5g' ? 5 : 2;
		const active = ifs.find((i) => i.gateway);
		inUse = !active ? '' : active.name === 'wwan' ? 'wifi' : (['dhcp', 'pppoe', 'static'].find((p) => p === active.proto) as Method) ?? '';
		wssid = String(aps[0]?.v.ssid ?? '');
		wkey = String(aps[0]?.v.key ?? '');
		if (inUse) choose(inUse);
	}
	let loading = $state(load());
	const apNames = $derived([...new Set(aps.map((a) => String(a.v.ssid ?? '')))]);

	async function applyNow() {
		applying = true;
		try {
			await applyPending();
			applied = true;
			toast.success('Applied and confirmed');
		} catch (e) {
			toast.error(e instanceof Error ? e.message : 'Apply failed');
		} finally {
			applying = false;
			await refreshChanges();
		}
	}
	async function discardAll() {
		await discard(changes.configs).catch(() => {});
		await refreshChanges();
		loading = load();
		go(0);
	}

	function choose(m: Method) {
		method = m;
		error = null;
		const wan = net.find((s) => s.name === 'wan');
		v = m !== 'wifi' && wan?.v.proto === m ? Object.fromEntries(wiredFields[m].map((f) => [f.key, list(wan.v[f.key]).join(' ')])) : {};
		joined =
			m === 'wifi' && sta
				? { ssid: String(sta.v.ssid ?? ''), encryption: String(sta.v.encryption ?? 'none'), key: String(sta.v.key ?? ''), band: staBand }
				: null;
	}
	function pick(n: AirNet) {
		joined = { ssid: n.ssid, band: n.band, key: '', encryption: n.security };
		error = null;
	}

	function problem(): { key: string; message: string } | null {
		if (step === 0 && !method) return { key: 'method', message: 'Choose how you connect to the internet' };
		if (step === 1 && method === 'wifi') {
			if (!joined) return { key: 'scan', message: 'Scan and pick the network to join' };
			if (joined.encryption !== 'none' && joined.key.length < 8)
				return { key: 'wk', message: 'The Wi-Fi password is at least 8 characters' };
		}
		if (step === 1 && method && method !== 'wifi') return wiredProblem(method, v);
		if (step === 2 && !skipWifi) {
			if (!wssid.trim()) return { key: 'ws', message: 'Give your Wi-Fi a name' };
			if (wkey.length < 8) return { key: 'wp', message: 'The password needs at least 8 characters' };
		}
		return null;
	}
	async function go(to: number) {
		step = to;
		error = null;
		await tick();
		heading?.focus();
	}
	async function submit(e: SubmitEvent) {
		e.preventDefault();
		error = problem();
		if (error) {
			await tick();
			document.getElementById(error.key)?.focus();
			return;
		}
		if (step < 3) return go(step + 1);
		busy = true;
		try {
			await stage(async () => {
				if (method === 'wifi' && joined) {
					await setUplinkNetwork({ device: await radioForBand(joined.band), ssid: joined.ssid, encryption: joined.encryption, key: joined.key });
					await useWifiUplink();
				} else if (method && method !== 'wifi') await useWired(method, v, '');
				if (!skipWifi)
					for (const ap of aps) {
						// Only what differs, so an unchanged name or password stages nothing.
						const want = { ssid: wssid.trim(), key: wkey, encryption: 'sae-mixed' };
						const diff = Object.fromEntries(Object.entries(want).filter(([k, x]) => ap.v[k] !== x));
						if (Object.keys(diff).length) await setOptions('wireless', ap.name, diff);
					}
			});
			await refreshChanges();
			await applyNow();
			await go(4);
		} catch {
			// stage() already toasted
		} finally {
			busy = false;
		}
	}

	const current = $derived(methods.find((m) => m.id === method));
	const describe = $derived(
		method === 'wifi'
			? `Join "${joined?.ssid}"`
			: method === 'pppoe'
				? `PPPoE as ${v.username ?? ''}`
				: method === 'static'
					? `Fixed address ${v.ipaddr ?? ''} via ${v.gateway ?? ''}`
					: (current?.title ?? '')
	);
	const wifiChanged = $derived(!skipWifi && aps.some((a) => a.v.ssid !== wssid.trim() || a.v.key !== wkey));
	const shownStep = $derived(Math.min(step, 3));
	const err = (key: string) => (error?.key === key ? error.message : undefined);
</script>

{#snippet node(Icon: typeof RouterIcon, label: string, you: boolean)}
	<div class="flex w-16 shrink-0 flex-col items-center gap-1.5">
		<span
			class="flex size-9 items-center justify-center rounded-xl border transition-colors
				{you ? 'border-primary bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}"
		>
			<Icon class="size-4" />
		</span>
		<span class="text-[10px] leading-none whitespace-nowrap {you ? 'font-medium text-foreground' : 'text-muted-foreground'}">{label}</span>
	</div>
{/snippet}
{#snippet link(air: boolean, active: boolean)}
	<div class="relative mt-[17px] h-2 min-w-5 flex-1 {active ? 'text-primary' : 'text-muted-foreground/60'}" aria-hidden="true">
		{#if air}<WifiIcon class="absolute -top-3.5 left-1/2 size-3 -translate-x-1/2" />{/if}
		<svg aria-hidden="true" viewBox="0 0 40 8" preserveAspectRatio="none" class="size-full" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
			<path d="M1 4h38" vector-effect="non-scaling-stroke" class:air class:flow={active} stroke-dasharray={air ? '3 5' : undefined} />
		</svg>
	</div>
{/snippet}
{#snippet path(m: (typeof methods)[number], active: boolean)}
	<!-- The card text says the same thing; this is decoration. -->
	<div aria-hidden="true" class="flex w-full items-start">
		{@render node(m.from, m.fromLabel, false)}
		{@render link(m.id === 'wifi', active)}
		{@render node(RouterIcon, 'This router', true)}
		{@render link(true, active)}
		{@render node(MonitorSmartphoneIcon, 'Devices', false)}
	</div>
{/snippet}
{#snippet secret(id: string, label: string, get: () => string, put: (x: string) => void, hint = '', auto = 'new-password')}
	<Field.Field data-invalid={err(id) ? true : undefined}>
		<Field.Label for={id}>{label}</Field.Label>
		<InputGroup.Root>
			<InputGroup.Input
				{id}
				type={shown[id] ? 'text' : 'password'}
				autocomplete={auto as never}
				aria-invalid={err(id) ? true : undefined}
				bind:value={get, put}
				disabled={id === 'wp' && skipWifi}
			/>
			<InputGroup.Addon align="inline-end">
				<InputGroup.Button size="icon-xs" aria-label={shown[id] ? 'Hide password' : 'Show password'} onclick={() => (shown[id] = !shown[id])}>
					{#if shown[id]}<EyeOffIcon />{:else}<EyeIcon />{/if}
				</InputGroup.Button>
			</InputGroup.Addon>
		</InputGroup.Root>
		{#if hint}<Field.Description>{hint}</Field.Description>{/if}
		<Field.Error>{err(id)}</Field.Error>
	</Field.Field>
{/snippet}

<div class="mx-auto grid w-full max-w-3xl gap-6">
	<nav aria-label="Setup steps">
		<div class="grid gap-2 sm:hidden">
			<p class="text-sm"><span class="text-muted-foreground">Step {shownStep + 1} of 4 ·</span> <b>{steps[shownStep]?.title}</b></p>
			<Progress value={((shownStep + 1) / 4) * 100} aria-label="Setup progress" />
		</div>
		<ol class="hidden items-center gap-3 text-sm sm:flex">
			{#each steps.slice(0, 4) as s, i (s.title)}
				{@const done = i < step}
				{@const back = done && step < 4}
				<li class="flex items-center gap-3" aria-current={i === step ? 'step' : undefined}>
					{#if i}<span class="h-px w-6 bg-border lg:w-10" aria-hidden="true"></span>{/if}
					<svelte:element
						this={back ? 'button' : 'div'}
						{...back ? { type: 'button', onclick: () => go(i) } : {}}
						class="flex items-center gap-2 rounded-full {back ? 'cursor-pointer hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none' : ''}"
					>
						<span
							class="flex size-7 shrink-0 items-center justify-center rounded-full border text-xs font-medium transition-colors
								{done ? 'border-primary bg-primary text-primary-foreground' : i === step ? 'border-primary text-primary' : 'text-muted-foreground'}"
						>
							{#if done}<CheckIcon class="size-3.5" /><span class="sr-only">Done:</span>{:else}{i + 1}{/if}
						</span>
						<span class={i === step ? 'font-medium' : 'text-muted-foreground'}>{s.title}</span>
					</svelte:element>
				</li>
			{/each}
		</ol>
	</nav>

	<form onsubmit={submit} oninput={() => (error = null)} novalidate>
		<Card.Root>
			<Card.Header>
				<Card.Title>
					<h2 bind:this={heading} tabindex="-1" class="flex items-center gap-2 text-lg outline-none">
						{#if step === 1 && current}<current.icon class="size-5 text-primary" />{/if}
						{step === 1 ? (current?.title ?? '') : step === 4 && !changes.configs.length ? 'All done' : steps[step]?.title}
					</h2>
				</Card.Title>
				{#if step === 0}
					<Card.Description>How does {brd.data ? `your ${brd.data.model}` : 'this router'} reach the internet?</Card.Description>
				{:else if steps[step]?.text}
					<Card.Description>{steps[step]?.text}</Card.Description>
				{/if}
			</Card.Header>
			<Card.Content>
				{#if step === 0}
					{#await loading}
						<div class="grid gap-3 sm:grid-cols-2" role="status" aria-label="Reading the current setup">
							{#each [0, 1, 2, 3] as i (i)}<Skeleton class="h-44 rounded-2xl" />{/each}
						</div>
					{:then}
						{#if cable !== null}
							<p class="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
								{#if cable}<CircleCheckIcon class="size-4 text-primary" />A cable is plugged into the WAN port. Unless your provider gave you a username, pick Cable, automatic.
								{:else}<InfoIcon class="size-4" />No cable detected in the WAN port. For a wireless connection, pick Wi-Fi from another router.{/if}
							</p>
						{/if}
						<RadioGroup.Root
							value={method}
							onValueChange={(m) => m !== method && choose(m as Method)}
							class="grid gap-3 sm:grid-cols-2"
							aria-label="Internet connection"
							aria-invalid={err('method') ? true : undefined}
							id="method"
						>
							{#each methods as m (m.id)}
								{@const on = method === m.id}
								<Field.Label for="m-{m.id}" class="transition-all has-data-checked:border-primary has-data-checked:ring-1 has-data-checked:ring-primary">
									<Field.Field orientation="horizontal" class="h-full items-start">
										<Field.Content class="h-full gap-3">
											<div class="flex items-center gap-3">
												<span
													class="flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors {on ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'}"
												>
													<m.icon class="size-4" />
												</span>
												<Field.Title>{m.title}</Field.Title>
												{#if inUse === m.id}<Badge variant="secondary" class="ml-auto">In use</Badge>{/if}
											</div>
											<Field.Description>{m.text}</Field.Description>
											<div class="mt-auto pt-1">{@render path(m, on)}</div>
										</Field.Content>
										<RadioGroup.Item value={m.id} id="m-{m.id}" aria-label={m.title} />
									</Field.Field>
								</Field.Label>
							{/each}
						</RadioGroup.Root>
						{#if err('method')}<p role="alert" class="mt-3 text-sm text-destructive">{err('method')}</p>{/if}
						<Alert.Root class="mt-4">
							<InfoIcon />
							<Alert.Title>Not sure which to pick?</Alert.Title>
							<Alert.Description>
								If your provider gave you a username and password, choose PPPoE. If you plug in a modem and it just works, choose Cable, automatic.
							</Alert.Description>
						</Alert.Root>
					{/await}
				{:else if step === 1}
					<Field.Group>
						{#if method === 'wifi'}
							<Field.Field data-invalid={err('scan') ? true : undefined}>
								<div class="flex flex-wrap items-center gap-3">
									<Button id="scan" variant="outline" onclick={() => (scanOpen = true)}>
										<WifiIcon />{joined ? 'Pick another network' : 'Scan for networks'}
									</Button>
									{#if joined}<span class="text-sm">Joining <b>{joined.ssid}</b></span>{/if}
								</div>
								<Field.Error>{err('scan')}</Field.Error>
							</Field.Field>
							{#if joined && joined.encryption !== 'none'}
								{@render secret('wk', `Password of ${joined.ssid}`, () => joined?.key ?? '', (x) => {
									if (joined) joined.key = x;
								}, '', 'current-password')}
							{/if}
						{:else if method}
							{#each wiredFields[method] as f (f.key)}
								{#if f.type === 'password'}
									{@render secret(f.key, f.label, () => v[f.key] ?? '', (x) => (v[f.key] = x), f.hint, f.auto)}
								{:else}
									<Field.Field data-invalid={err(f.key) ? true : undefined}>
										<Field.Label for={f.key}>{f.label}</Field.Label>
										<InputGroup.Root>
											<InputGroup.Input
												id={f.key}
												autocomplete={(f.auto ?? 'off') as never}
												aria-invalid={err(f.key) ? true : undefined}
												bind:value={() => v[f.key] ?? '', (x) => (v[f.key] = x)}
											/>
										</InputGroup.Root>
										{#if f.hint}<Field.Description>{f.hint}</Field.Description>{/if}
										<Field.Error>{err(f.key)}</Field.Error>
									</Field.Field>
								{/if}
							{/each}
						{/if}
					</Field.Group>
				{:else if step === 2}
					<Field.Group>
						<Field.Field data-invalid={err('ws') ? true : undefined} data-disabled={skipWifi || undefined}>
							<Field.Label for="ws">Network name</Field.Label>
							<InputGroup.Root>
								<InputGroup.Input id="ws" autocomplete="off" aria-invalid={err('ws') ? true : undefined} bind:value={wssid} disabled={skipWifi} />
							</InputGroup.Root>
							{#if apNames.length > 1}
								<Field.Description>Now {apNames.map((n) => `"${n}"`).join(' and ')}. Both bands will use this one name.</Field.Description>
							{/if}
							<Field.Error>{err('ws')}</Field.Error>
						</Field.Field>
						{@render secret('wp', 'Password', () => wkey, (x) => (wkey = x), 'At least 8 characters. WPA2 and WPA3 devices can both join.')}
						<Field.Field orientation="horizontal">
							<Checkbox id="skip" bind:checked={skipWifi} />
							<Field.Label for="skip" class="font-normal">Keep my current Wi-Fi settings</Field.Label>
						</Field.Field>
					</Field.Group>
				{:else if step === 3}
					<div class="grid gap-4">
						<dl class="grid gap-3 text-sm">
							<div class="flex items-start gap-3">
								{#if current}<current.icon class="mt-0.5 size-4 text-primary" />{/if}
								<div><dt class="text-muted-foreground">Internet</dt><dd class="font-medium break-all">{describe}</dd></div>
							</div>
							<div class="flex items-start gap-3">
								<WifiIcon class="mt-0.5 size-4 text-primary" />
								<div>
									<dt class="text-muted-foreground">Your Wi-Fi</dt>
									<dd class="font-medium break-all">{wifiChanged
											? `"${wssid.trim()}" on every band${aps.some((a) => a.v.key !== wkey) ? ', new password' : ''}`
											: 'Unchanged'}</dd>
								</div>
							</div>
						</dl>
						<Alert.Root>
							<TriangleAlertIcon />
							<Alert.Title>What happens when you apply</Alert.Title>
							<Alert.Description>
								<p>
									The internet connection restarts{wifiChanged ? ' and the Wi-Fi comes back with the new name' : ''}, so expect a
									drop of about 30 seconds.{inUse && (inUse === 'wifi') !== (method === 'wifi')
										? ` The ${inUse === 'wifi' ? 'Wi-Fi link to the other router' : 'cable connection'} you use now is switched off.`
										: ''}
								</p>
								<p>If this page cannot reach the router afterwards, it undoes everything by itself within 90 seconds.</p>
							</Alert.Description>
						</Alert.Root>
					</div>
				{:else if changes.configs.length}
					<Alert.Root>
						<CircleCheckIcon />
						<Alert.Title>Saved, not live yet</Alert.Title>
						<Alert.Description>
							Apply it now, or later from the bar at the top. If this page cannot reach the router afterwards, it undoes everything by itself.{wifiChanged ? ' Then reconnect your devices to the new Wi-Fi name.' : ''}
						</Alert.Description>
					</Alert.Root>
				{:else}
					<Alert.Root>
						<InfoIcon />
						<Alert.Title>{applied ? 'Your setup is live' : 'Nothing is waiting to be applied'}</Alert.Title>
						<Alert.Description>{applied ? 'The changes are applied and confirmed.' : 'The staged setup was applied or discarded.'}</Alert.Description>
					</Alert.Root>
					{#if applied && !skipWifi && wssid.trim() && wkey}
						<div class="mt-3 flex items-center gap-4 text-sm">
							<WifiQr network={{ ssid: wssid.trim(), encryption: 'sae-mixed', key: wkey }} class="w-36 shrink-0" />
							<p class="text-muted-foreground">Scan with a phone camera to join <b>{wssid.trim()}</b>. It holds the password, so show it only to people you would give the password to.</p>
						</div>
					{/if}
					{#key check}
						{#await Promise.all([uplink(), routerStatus()])}
							<Alert.Root class="mt-3"><Spinner /><Alert.Title>Checking the internet connection</Alert.Title></Alert.Root>
						{:then [u, status]}
							{@const ok = u && status !== 'no-internet'}
							<Alert.Root class="mt-3">
								{#if ok}<CircleCheckIcon />{:else}<TriangleAlertIcon />{/if}
								<Alert.Title>{ok ? 'Internet reachable' : 'No internet yet'}</Alert.Title>
								<Alert.Description>
									{u ? `Connected through ${u.name}${u['ipv4-address']?.[0] ? ` (${u['ipv4-address'][0].address})` : ''}${ok ? '.' : ', but nothing beyond it answers yet.'}` : 'Give it about 30 seconds after applying, then check again.'}
								</Alert.Description>
							</Alert.Root>
						{:catch}
							<Alert.Root class="mt-3"><TriangleAlertIcon /><Alert.Title>The router is not answering yet</Alert.Title></Alert.Root>
						{/await}
					{/key}
					<Button variant="outline" size="sm" class="mt-3" onclick={() => check++}>Check again</Button>
				{/if}
			</Card.Content>
			<Card.Footer class="flex-col-reverse gap-2 sm:flex-row sm:justify-between">
				{#if step < 4}
					<Button variant="outline" class="w-full sm:w-auto {step ? '' : 'invisible max-sm:hidden'}" disabled={!step || busy || applying} onclick={() => go(step - 1)}>
						<ArrowLeftIcon />Back
					</Button>
					<Button type="submit" class="w-full sm:w-auto" disabled={busy || applying}>
						{#if step < 3}Continue<ArrowRightIcon />{:else}{busy || applying ? 'Applying…' : 'Apply setup'}{/if}
					</Button>
				{:else if changes.configs.length}
					<Button variant="outline" class="w-full sm:w-auto" disabled={applying} onclick={discardAll}>Discard</Button>
					<Button class="w-full sm:w-auto" disabled={applying} onclick={applyNow}>{applying ? 'Applying…' : 'Apply now'}</Button>
				{:else}
					<Button variant="outline" class="w-full sm:w-auto" onclick={() => {
							loading = load();
							go(0);
						}}>Start over</Button>
				{/if}
			</Card.Footer>
		</Card.Root>
	</form>
</div>
<ScanJoin bind:open={scanOpen} onpick={pick} />

<style>
	path {
		transition: opacity 150ms;
	}
	:global([data-slot='field-label']:hover) path {
		opacity: 1;
	}
	@media (prefers-reduced-motion: no-preference) {
		.flow.air,
		:global([data-slot='field-label']:hover) .air {
			animation: flow 0.9s linear infinite;
		}
	}
	@keyframes flow {
		to {
			stroke-dashoffset: -7;
		}
	}
</style>
