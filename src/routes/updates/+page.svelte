<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { board, sysInfo } from '$lib/api';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { poll } from '$lib/poll.svelte';
	import { type Room, roomCheck } from '$lib/room';
	import { packages } from '$lib/system';
	import { compareRelease, fetchLatest, type Latest, releaseVersion, series, upgradable } from '$lib/updates';
	import { availablePackages, updateLists, upgradePackage, validPackage } from '$lib/write';

	const info = poll('Updates', board, 600000);
	const pk = poll('Updates packages', packages, 300000);
	const current = $derived(releaseVersion(info.data?.release.description ?? ''));

	let latest = $state<Latest | null>(null);
	let latestFailed = $state(false);
	fetchLatest().then((l) => (latest = l), () => (latestFailed = true));

	// Only the same release series gets a plain "update"; a new series changes the kernel and needs care.
	const firmware = $derived.by(() => {
		if (!current || !latest) return null;
		const sameSeries = [latest.stable_version, latest.oldstable_version].find((v) => v && series(v) === series(current));
		if (sameSeries && compareRelease(sameSeries, current) > 0) return { kind: 'point' as const, version: sameSeries };
		if (compareRelease(latest.stable_version, current) > 0 && series(latest.stable_version) !== series(current))
			return { kind: 'series' as const, version: latest.stable_version };
		return { kind: 'current' as const, version: current };
	});

	let found = $state<ReturnType<typeof upgradable<{ name: string; version: string; desc: string; sizeKb?: number }>> | null>(null);
	let checking = $state(false);
	async function check() {
		checking = true;
		try {
			const r = await updateLists();
			if (r.code !== 0) throw new Error('lists');
			found = upgradable(pk.data ?? (await packages()), await availablePackages());
		} catch {
			toast.error('Could not check (no internet, or write access not installed?)');
		} finally {
			checking = false;
		}
	}

	let pending = $state<{ name: string; size?: number } | null>(null);
	let open = $state(false);
	let room = $state<Room | null>(null);
	async function ask(row: { name: string; sizeKb?: number }) {
		if (!validPackage(row.name)) return toast.error('Not a valid package name');
		room = roomCheck((await sysInfo().catch(() => null))?.root.free ?? 0, row.sizeKb);
		pending = { name: row.name, size: row.sizeKb };
		open = true;
	}
	async function run() {
		if (!pending || (room && !room.ok)) return;
		const { name } = pending;
		try {
			const r = await upgradePackage(name);
			if (r.code === 0) {
				toast.success(`${name} upgraded`);
				found = found?.filter((p) => p.name !== name) ?? null;
				pk.refresh();
			} else toast.error(`${name}: failed. ${(r.stderr || r.stdout || '').slice(0, 200)}`);
		} catch {
			toast.error('Not allowed (write access not installed?)');
		}
	}
</script>

<div class="grid gap-6">
	<Card.Root>
		<Card.Header>
			<Card.Title>Router firmware</Card.Title>
			<Card.Description>
				Installed: OpenWrt {current ?? '…'}.
				{#if latest}Latest stable: {latest.stable_version}.{/if}
			</Card.Description>
		</Card.Header>
		<Card.Content class="grid gap-3 text-sm">
			{#if latestFailed}
				<p class="text-muted-foreground">Could not reach openwrt.org to look for a newer release.</p>
			{:else if !firmware}
				<p class="text-muted-foreground">Checking…</p>
			{:else if firmware.kind === 'current'}
				<Badge variant="secondary" class="w-fit">Up to date</Badge>
			{:else if firmware.kind === 'point'}
				<Badge class="w-fit">OpenWrt {firmware.version} is available</Badge>
				<p>A fix release for your series. Back up first, then update with LuCI's Attended Sysupgrade, which keeps your settings.</p>
			{:else}
				<Badge variant="outline" class="w-fit">New series {series(firmware.version)} is out</Badge>
				<p>Read its release notes before moving, since a new series can change how some settings work.</p>
			{/if}
			<p class="text-muted-foreground">
				Nyx doesn't flash firmware. A bad image can brick the router, so that step stays in
				<a class="underline" href="/cgi-bin/luci/admin/system/attendedsysupgrade">LuCI</a> where it checks the image first.
			</p>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<Card.Title>Package updates</Card.Title>
			<Card.Description>
				Checks your package feeds for newer versions of what is installed. Each one is upgraded on its own, after
				checking there is room.
			</Card.Description>
			<Card.Action><Button size="sm" onclick={check} disabled={checking}>{checking ? 'Checking…' : 'Check for updates'}</Button></Card.Action>
		</Card.Header>
		<Card.Content>
			{#if found === null}
				<p class="text-sm text-muted-foreground">Not checked yet.</p>
			{:else if !found.length}
				<Badge variant="secondary">Everything is up to date</Badge>
			{:else}
				<DataTable
					rows={found.map((p) => ({ ...p, id: p.name }))}
					columns={[
						{ key: 'name', label: 'Package', class: 'font-medium' },
						{ key: 'from', label: 'Now', class: 'font-mono text-xs' },
						{ key: 'version', label: 'New', class: 'font-mono text-xs' },
						{ key: 'id', label: '' }
					]}
				>
					{#snippet cell(row, key)}
						{#if key === 'id'}
							<Button variant="ghost" size="sm" onclick={() => ask(row)}>Upgrade</Button>
						{:else}{row[key as keyof typeof row]}{/if}
					{/snippet}
				</DataTable>
			{/if}
		</Card.Content>
	</Card.Root>
</div>

<Confirm
	bind:open
	title={pending ? `Upgrade ${pending.name}?` : ''}
	description={room?.message ?? ''}
	action={room && !room.ok ? 'Cancel' : 'Upgrade'}
	onconfirm={run}
/>
