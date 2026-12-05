<script lang="ts">
	import './layout.css';
	import ArrowLeftIcon from '@lucide/svelte/icons/arrow-left';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { ModeWatcher, toggleMode } from 'mode-watcher';
	import { page } from '$app/state';
	import { changes } from '$lib/changes.svelte';
	import AppSidebar from '$lib/components/app-sidebar.svelte';
	import Login from '$lib/components/login.svelte';
	import PageSearch from '$lib/components/page-search.svelte';
	import PageTitle from '$lib/components/page-title.svelte';
	import PendingChanges from '$lib/components/pending-changes.svelte';
	import { Alert, AlertDescription } from '$lib/components/ui/alert';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { Separator } from '$lib/components/ui/separator';
	import * as Sidebar from '$lib/components/ui/sidebar';
	import { Toaster } from '$lib/components/ui/sonner';
	import { loadNames } from '$lib/names.svelte';
	import { titles } from '$lib/nav';
	import { auth, logout } from '$lib/ubus.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	// Over plain HTTP the password and every change cross the network readable. localhost is exempt.
	const insecure =
		location.protocol === 'http:' && !['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);

	// Plain interface and device names, re-read after any staged or applied change.
	$effect(() => {
		if (auth.ok) {
			void changes.gen;
			loadNames();
		}
	});
</script>

<svelte:head>
	{#if !auth.ok}<title>Sign in · Nyx</title>{/if}
</svelte:head>
<ModeWatcher />
<Toaster />
{#if !auth.ok}
	<Login />
{:else}
<PageTitle />
<Sidebar.Provider>
	<AppSidebar />
	<Sidebar.Inset class="min-w-0">
		<header class="flex h-14 items-center gap-2 px-4">
			<Sidebar.Trigger />
			<Separator orientation="vertical" class="h-4" />
			<h1 class="font-semibold">{titles[page.route.id ?? ''] ?? ''}</h1>
			{#if import.meta.env.MODE === 'demo'}
				<Badge variant="secondary">Demo: simulated router</Badge>
				<Button variant="ghost" size="sm" href="/"><ArrowLeftIcon />Project page</Button>
			{/if}
			<div class="ml-auto flex items-center gap-1">
				<PageSearch />
				<Button variant="ghost" onclick={logout}>Sign out</Button>
				<Button variant="ghost" size="icon" onclick={toggleMode} aria-label="Toggle theme">
					<SunIcon class="dark:hidden" />
					<MoonIcon class="hidden dark:block" />
				</Button>
			</div>
		</header>
		{#if insecure}
			<Alert variant="destructive" class="mx-4 mb-2 w-auto">
				<AlertDescription>
					This page is not encrypted. Anyone on the network can read your password and changes. Open it over https:// instead.
				</AlertDescription>
			</Alert>
		{/if}
		<PendingChanges />
		<main class="p-4">{@render children()}</main>
	</Sidebar.Inset>
</Sidebar.Provider>
{/if}
