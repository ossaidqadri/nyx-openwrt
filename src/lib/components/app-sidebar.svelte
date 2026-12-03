<script lang="ts">
	import ChevronRightIcon from '@lucide/svelte/icons/chevron-right';
	import ExternalLinkIcon from '@lucide/svelte/icons/external-link';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import { changes } from '$lib/changes.svelte';
	import SidebarBrand from '$lib/components/sidebar-brand.svelte';
	import * as Collapsible from '$lib/components/ui/collapsible';
	import { Label } from '$lib/components/ui/label';
	import * as Sidebar from '$lib/components/ui/sidebar';
	import { Switch } from '$lib/components/ui/switch';
	import { leaves, type NavItem, navFor } from '$lib/nav';
	import { raw, setRaw } from '$lib/raw.svelte';

	const KEY = 'nyx.nav';
	const stored = (): Record<string, boolean> => {
		try {
			return JSON.parse(localStorage.getItem(KEY) ?? '{}');
		} catch {
			return {};
		}
	};
	let opened = $state<Record<string, boolean>>(stored());
	const toggle = (label: string, v: boolean) => {
		opened[label] = v;
		localStorage.setItem(KEY, JSON.stringify(opened));
	};

	// Hash routing keeps the page in the hash, so url.pathname is always the base; the route id is the page.
	const current = $derived(page.route.id ?? '');
	const pending = (config?: string) => !!config && changes.configs.includes(config);
	const count = (item: NavItem) => leaves(item).some((l) => pending(l.config));
	const hasActive = (item: NavItem) => leaves(item).some((l) => l.href === current);
	// shortcut: TypeScript cannot check a union of more than 25 routes against resolve(); every href comes from nav.ts.
	const url = (href: string) => resolve(href as '/');
</script>

<Sidebar.Root collapsible="icon">
	<Sidebar.Header><SidebarBrand /></Sidebar.Header>
	<Sidebar.Content>
		{#each navFor(raw.on) as g (g.group)}
			<Sidebar.Group>
				<Sidebar.GroupLabel>{g.group}</Sidebar.GroupLabel>
				<Sidebar.Menu>
					{#each g.items as item (item.label)}
						{#if 'children' in item}
							<Collapsible.Root open={opened[item.label] ?? hasActive(item)} onOpenChange={(v) => toggle(item.label, v)} class="group/collapsible">
								<Sidebar.MenuItem>
									<Collapsible.Trigger>
										{#snippet child({ props })}
											<Sidebar.MenuButton {...props} tooltipContent={item.label} isActive={hasActive(item)}>
												<item.icon />
												<span>{item.label}</span>
												<ChevronRightIcon class="ms-auto transition-transform group-data-[state=open]/collapsible:rotate-90" />
											</Sidebar.MenuButton>
										{/snippet}
									</Collapsible.Trigger>
									{#if count(item)}<span class="absolute end-8 top-3 size-1.5 rounded-full bg-amber-500" role="img" aria-label="unapplied changes"></span>{/if}
									<Collapsible.Content>
										<Sidebar.MenuSub>
											{#each item.children as c (c.href)}
												<Sidebar.MenuSubItem>
													<Sidebar.MenuSubButton isActive={current === c.href}>
														{#snippet child({ props })}
															<a href={url(c.href)} {...props}>
																<span>{c.label}</span>
																{#if pending(c.config)}<span class="ms-auto size-1.5 rounded-full bg-amber-500" role="img" aria-label="unapplied changes"></span>{/if}
															</a>
														{/snippet}
													</Sidebar.MenuSubButton>
												</Sidebar.MenuSubItem>
											{/each}
										</Sidebar.MenuSub>
									</Collapsible.Content>
								</Sidebar.MenuItem>
							</Collapsible.Root>
						{:else}
							<Sidebar.MenuItem>
								<Sidebar.MenuButton isActive={current === item.href} tooltipContent={item.label}>
									{#snippet child({ props })}
										<a href={url(item.href)} {...props}>
											<item.icon />
											<span>{item.label}</span>
											{#if pending(item.config)}<span class="ms-auto size-1.5 rounded-full bg-amber-500" role="img" aria-label="unapplied changes"></span>{/if}
										</a>
									{/snippet}
								</Sidebar.MenuButton>
							</Sidebar.MenuItem>
						{/if}
					{/each}
				</Sidebar.Menu>
			</Sidebar.Group>
		{/each}
	</Sidebar.Content>
	<Sidebar.Footer>
		<div class="grid gap-1 px-2 group-data-[collapsible=icon]:hidden">
			<div class="flex items-center justify-between gap-2 text-sm">
			<Label for="raw-values">Advanced mode</Label>
			<Switch id="raw-values" checked={raw.on} onCheckedChange={setRaw} />
		</div>
			<p class="text-xs text-muted-foreground">All pages and the router's own names.</p>
		</div>
		<Sidebar.Menu>
			<Sidebar.MenuItem>
				<Sidebar.MenuButton tooltipContent="LuCI">
					{#snippet child({ props })}
						<a href="/cgi-bin/luci" {...props}>
							<ExternalLinkIcon />
							<span>LuCI</span>
						</a>
					{/snippet}
				</Sidebar.MenuButton>
			</Sidebar.MenuItem>
		</Sidebar.Menu>
		<p class="px-2 text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">Nyx v{__NYX_VERSION__}</p>
	</Sidebar.Footer>
	<Sidebar.Rail />
</Sidebar.Root>
