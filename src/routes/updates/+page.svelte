<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { board, exec, sysInfo } from '$lib/api';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import * as Dialog from '$lib/components/ui/dialog';
	import { poll } from '$lib/poll.svelte';
	import { type Room, roomCheck } from '$lib/room';
	import { packages } from '$lib/system';
	import { call } from '$lib/ubus.svelte';
	import {
		compareRelease,
		fetchLatest,
		fetchNotes,
		growthKb,
		imagePackages,
		isCritical,
		type Latest,
		type Notes,
		NYX,
		parseUpgradable,
		releaseVersion,
		series
	} from '$lib/updates';
	import { downloadBackup, packageSizes, updateLists, upgradePackages, validPackage } from '$lib/write';

	async function loadUpgrades() {
		const r = await exec('/usr/bin/apk', ['list', '-u']);
		if (!r) throw new Error('read permission file not installed');
		const db = await call<{ data: string }>('file', 'read', { path: '/rom/lib/apk/db/installed' }).catch(() => null);
		const image = imagePackages(db?.data ?? '');
		const firmwarePart = (n: string) => image.has(n) || isCritical(n);
		const all = parseUpgradable(r.stdout ?? '');
		return {
			nyx: all.filter((u) => NYX.includes(u.name)),
			addons: all.filter((u) => !NYX.includes(u.name) && !firmwarePart(u.name)),
			base: all.filter((u) => !NYX.includes(u.name) && firmwarePart(u.name))
		};
	}

	const up = poll('Updates', loadUpgrades, 600000);
	const pk = poll('Installed packages', packages, 300000);
	const info = poll('Firmware', board, 600000);
	const current = $derived(releaseVersion(info.data?.release.description ?? ''));
	const nyxNow = $derived(pk.data?.find((p) => p.name === 'nyx-ui')?.version);
	const hasAsu = $derived(!!pk.data?.some((p) => p.name === 'luci-app-attendedsysupgrade'));

	let latest = $state<Latest | null>(null);
	let latestFailed = $state(false);
	fetchLatest().then((l) => (latest = l), () => (latestFailed = true));
	// A fix release in the same series is a plain update; a new series changes more and needs the release notes.
	const firmware = $derived.by(() => {
		if (!current || !latest) return null;
		const same = [latest.stable_version, latest.oldstable_version].find((v) => v && series(v) === series(current));
		if (same && compareRelease(same, current) > 0) return { kind: 'point' as const, version: same };
		if (compareRelease(latest.stable_version, current) > 0) return { kind: 'series' as const, version: latest.stable_version };
		return { kind: 'current' as const, version: current };
	});

	const total = $derived(up.data ? up.data.nyx.length + up.data.addons.length : 0);
	let notes = $state<Notes | null>(null);
	let notesOpen = $state(false);
	async function showNotes() {
		notesOpen = true;
		notes ??= await fetchNotes().catch(() => null);
	}
	let busy = $state('');

	async function room(names: string[]): Promise<Room> {
		const [free, avail, inst] = await Promise.all([
			sysInfo().then((s) => s.root.free),
			packageSizes('available', names),
			packageSizes('installed', names)
		]);
		return roomCheck(free, growthKb(names, avail, inst));
	}
	async function check() {
		busy = 'check';
		try {
			const r = await updateLists();
			if (r.code !== 0) throw new Error('lists');
			up.refresh();
			toast.success('Checked your package feeds');
		} catch {
			toast.error('Could not check (no internet, or write access not installed?)');
		} finally {
			busy = '';
		}
	}
	async function updateNyx() {
		busy = 'nyx';
		try {
			const names = NYX.filter((n) => pk.data?.some((p) => p.name === n));
			const r = await room(names);
			if (!r.ok) return void toast.error(r.message);
			const res = await upgradePackages(...names);
			if (res.code !== 0) return void toast.error(`Update failed. ${(res.stderr || res.stdout || '').slice(0, 200)}`);
			toast.success('Nyx updated, reloading…');
			setTimeout(() => location.reload(), 1200); // the open page's chunks were replaced
		} catch (e) {
			// The package's own post-upgrade step reloads rpcd, which can cut this very call after the upgrade worked.
			const after = (await packages().catch(() => null))?.find((p) => p.name === 'nyx-ui')?.version;
			if (after && after !== nyxNow) {
				toast.success('Nyx updated, reloading…');
				setTimeout(() => location.reload(), 1200);
			} else toast.error(`Update failed: ${e instanceof Error ? e.message : 'unknown error'}`);
		} finally {
			busy = '';
		}
	}

	let pending = $state<string[]>([]);
	let open = $state(false);
	let roomMsg = $state<Room | null>(null);
	async function ask(names: string[]) {
		if (!names.every(validPackage)) return toast.error('Not a valid package name');
		roomMsg = await room(names).catch(() => null);
		pending = names;
		open = true;
	}
	async function runPending() {
		if (!pending.length || (roomMsg && !roomMsg.ok)) return;
		busy = 'addons';
		try {
			const r = await upgradePackages(...pending);
			if (r.code === 0) toast.success('Upgraded');
			else toast.error(`Failed. ${(r.stderr || r.stdout || '').slice(0, 200)}`);
			up.refresh();
		} catch {
			toast.error('Not allowed (write access not installed?)');
		} finally {
			busy = '';
		}
	}
</script>

<div class="grid gap-6">
	<Card.Root>
		<Card.Header>
			<Card.Title>
				{#if !up.data}Checking…{:else if total}{total} update{total === 1 ? '' : 's'} ready{:else}Everything is up to date{/if}
			</Card.Title>
			<Card.Description>Looks at the package feeds your router already uses.</Card.Description>
			<Card.Action>
				<Button size="sm" variant="outline" onclick={check} disabled={busy === 'check'}>
					{busy === 'check' ? 'Checking…' : 'Check now'}
				</Button>
			</Card.Action>
		</Card.Header>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Nyx</Card.Title>
			<Card.Description>
				Installed: {nyxNow ?? '…'}.
				{#if up.data?.nyx[0]}New: {up.data.nyx[0].to}. <button type="button" class="underline" onclick={showNotes}>What's new</button>{/if}
			</Card.Description>
			<Card.Action class="flex gap-2">
				<Button size="sm" variant="outline" onclick={check} disabled={busy === 'check'}>
					{busy === 'check' ? 'Checking…' : 'Check again'}
				</Button>
				{#if up.data?.nyx.length}
					<Button size="sm" onclick={updateNyx} disabled={busy === 'nyx'}>{busy === 'nyx' ? 'Updating…' : 'Update Nyx'}</Button>
				{/if}
			</Card.Action>
		</Card.Header>
		{#if up.data && !up.data.nyx.length}
			<Card.Content><Badge variant="secondary">Up to date</Badge></Card.Content>
		{/if}
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Add-ons</Card.Title>
			<Card.Description>Software you installed yourself. Each upgrade checks there is room first.</Card.Description>
			{#if up.data?.addons.length}
				<Card.Action>
					<Button size="sm" variant="outline" onclick={() => ask(up.data?.addons.map((u) => u.name) ?? [])} disabled={busy === 'addons'}>Update all</Button>
				</Card.Action>
			{/if}
		</Card.Header>
		<Card.Content>
			{#if !up.data}
				<p class="text-sm text-muted-foreground">Checking…</p>
			{:else if !up.data.addons.length}
				<Badge variant="secondary">Up to date</Badge>
			{:else}
				<DataTable
					rows={up.data.addons.map((p) => ({ ...p, id: p.name }))}
					columns={[
						{ key: 'name', label: 'Package', class: 'font-medium' },
						{ key: 'from', label: 'Now', class: 'font-mono text-xs' },
						{ key: 'to', label: 'New', class: 'font-mono text-xs' },
						{ key: 'id', label: '' }
					]}
				>
					{#snippet cell(row, key)}
						{#if key === 'id'}
							<Button variant="ghost" size="sm" onclick={() => ask([row.name])}>Upgrade</Button>
						{:else}{row[key as keyof typeof row]}{/if}
					{/snippet}
				</DataTable>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Router firmware</Card.Title>
			<Card.Description>
				{#if current}Installed: OpenWrt {current}.{:else}This is a development build, so there is nothing to compare.{/if}
				{#if latest && current}Latest stable: {latest.stable_version}.{/if}
			</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-3 text-sm">
			{#if latestFailed}
				<p class="text-muted-foreground">Could not reach openwrt.org to look for a newer release.</p>
			{:else if current && !firmware}
				<p class="text-muted-foreground">Checking…</p>
			{:else if firmware?.kind === 'current'}
				<Badge variant="secondary" class="w-fit">Up to date</Badge>
			{:else if firmware}
				<Badge class="w-fit">OpenWrt {firmware.version} is available</Badge>
				<p>
					{firmware.kind === 'point'
						? 'A fix release for your version.'
						: 'A newer release series. Read its release notes first, since settings can work differently.'}
					Download a backup, then update with Attended Sysupgrade, which keeps your settings.
				</p>
				<div class="flex flex-wrap gap-2">
					<Button size="sm" variant="outline" onclick={() => downloadBackup().catch(() => toast.error('Backup failed'))}>Download backup</Button>
					{#if hasAsu}<Button size="sm" href="/cgi-bin/luci/admin/system/attendedsysupgrade">Open Attended Sysupgrade</Button>{/if}
				</div>
			{/if}
			<p class="text-muted-foreground">
				Nyx doesn't flash firmware itself. A bad image can brick the router, so that step stays where the image is checked first.
			</p>
		</Card.Content>
	</Card.Root>

	{#if up.data?.base.length}
		<details class="rounded-3xl border p-4 text-sm">
			<summary class="cursor-pointer font-medium">Included with your firmware: {up.data.base.length} newer builds</summary>
			<p class="mt-3 text-muted-foreground">
				These come with OpenWrt, or run your Wi-Fi, internet, DNS or web pages (LuCI included, which must be updated as one set). They arrive together in a firmware update. Updating them one by
				one can cut Wi-Fi or internet partway, so Nyx leaves them alone.
			</p>
			<p class="mt-2 font-mono text-xs text-muted-foreground">{up.data.base.map((u) => u.name).join(', ')}</p>
		</details>
	{/if}
</div>

<Dialog.Root bind:open={notesOpen}>
	<Dialog.Content>
		<Dialog.Header>
			<Dialog.Title>What's new in Nyx {notes?.version ?? ''}</Dialog.Title>
		</Dialog.Header>
		{#if !notes}
			<p class="text-sm text-muted-foreground">Loading…</p>
		{:else if !notes.sections.length}
			<p class="text-sm text-muted-foreground">No notes for this release.</p>
		{:else}
			<div class="grid max-h-[60vh] gap-4 overflow-auto text-sm">
				{#each notes.sections as sec (sec.title)}
					<div>
						<h3 class="mb-1 font-medium">{sec.title}</h3>
						<ul class="list-disc space-y-1 pl-5 text-muted-foreground">
							{#each sec.items as item (item)}<li>{item}</li>{/each}
						</ul>
					</div>
				{/each}
			</div>
		{/if}
	</Dialog.Content>
</Dialog.Root>

<Confirm
	bind:open
	title={`Upgrade ${pending.length === 1 ? pending[0] : `${pending.length} packages`}?`}
	description={roomMsg?.message ?? 'Could not check the free space, so keep at least 1 MB free.'}
	action={roomMsg && !roomMsg.ok ? 'Cancel' : 'Upgrade'}
	onconfirm={runPending}
/>
