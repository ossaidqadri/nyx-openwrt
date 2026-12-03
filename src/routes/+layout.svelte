<script lang="ts">
	import './layout.css';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import MoonIcon from '@lucide/svelte/icons/moon';
	import SunIcon from '@lucide/svelte/icons/sun';
	import { ModeWatcher, toggleMode } from 'mode-watcher';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Login from '$lib/components/login.svelte';
	import PendingChanges from '$lib/components/pending-changes.svelte';
	import SidebarBrand from '$lib/components/sidebar-brand.svelte';
	import { Button } from '$lib/components/ui/button';
	import { Label } from '$lib/components/ui/label';
	import { Separator } from '$lib/components/ui/separator';
	import * as Sidebar from '$lib/components/ui/sidebar';
	import { Toaster } from '$lib/components/ui/sonner';
	import { Switch } from '$lib/components/ui/switch';
	import { nav, titles } from '$lib/nav';
	import { raw, setRaw } from '$lib/raw.svelte';
	import { auth, logout } from '$lib/ubus.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<ModeWatcher />
<Toaster />
{#if !auth.ok}
	<Login />
{:else}
<Sidebar.Provider>
	<Sidebar.Root>
		<Sidebar.Header><SidebarBrand /></Sidebar.Header>
		<Sidebar.Content>
			{#each nav as g (g.group)}
				<Sidebar.Group>
					<Sidebar.GroupLabel>{g.group}</Sidebar.GroupLabel>
					<Sidebar.Menu>
						{#each g.items as item (item.href)}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton isActive={page.url.pathname === item.href}>
									{#snippet child({ props })}
										<!-- shortcut: TypeScript cannot check a union of more than 25 routes against resolve(); every href comes from nav.ts. -->
										<a href={resolve(item.href as '/')} {...props}>
											<item.icon />
											<span>{item.label}</span>
										</a>
									{/snippet}
								</Sidebar.MenuButton>
							</Sidebar.MenuItem>
						{/each}
					</Sidebar.Menu>
				</Sidebar.Group>
			{/each}
		</Sidebar.Content>
		<Sidebar.Footer>
			<div class="flex items-center justify-between gap-2 px-2 text-sm">
				<Label for="raw-values">Show raw values</Label>
				<Switch id="raw-values" checked={raw.on} onCheckedChange={setRaw} />
			</div>
			<Sidebar.Menu>
				<Sidebar.MenuItem>
					<Sidebar.MenuButton>
						{#snippet child({ props })}
							<!-- eslint-disable-next-line -->
							<a href="/cgi-bin/luci" {...props}>
								<ExternalLinkIcon />
								<span>LuCI</span>
							</a>
						{/snippet}
					</Sidebar.MenuButton>
				</Sidebar.MenuItem>
			</Sidebar.Menu>
		</Sidebar.Footer>
	</Sidebar.Root>
	<Sidebar.Inset>
		<header class="flex h-14 items-center gap-2 px-4">
			<Sidebar.Trigger />
			<Separator orientation="vertical" class="h-4" />
			<h1 class="font-semibold">{titles[page.url.pathname] ?? ''}</h1>
			<div class="ml-auto flex gap-1">
				<Button variant="ghost" onclick={logout}>Sign out</Button>
				<Button variant="ghost" size="icon" onclick={toggleMode} aria-label="Toggle theme">
					<SunIcon class="dark:hidden" />
					<MoonIcon class="hidden dark:block" />
				</Button>
			</div>
		</header>
		<PendingChanges />
		<main class="p-4">{@render children()}</main>
	</Sidebar.Inset>
</Sidebar.Provider>
{/if}
