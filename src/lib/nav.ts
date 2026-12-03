import ActivityIcon from '@lucide/svelte/icons/activity';
import ArchiveIcon from '@lucide/svelte/icons/archive';
import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
import BlocksIcon from '@lucide/svelte/icons/blocks';
import CableIcon from '@lucide/svelte/icons/cable';
import ChartLineIcon from '@lucide/svelte/icons/chart-line';
import ClockIcon from '@lucide/svelte/icons/clock';
import CpuIcon from '@lucide/svelte/icons/cpu';
import GaugeIcon from '@lucide/svelte/icons/gauge';
import GlobeIcon from '@lucide/svelte/icons/globe';
import GlobeLockIcon from '@lucide/svelte/icons/globe-lock';
import HardDriveIcon from '@lucide/svelte/icons/hard-drive';
import KeyRoundIcon from '@lucide/svelte/icons/key-round';
import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
import ListIcon from '@lucide/svelte/icons/list';
import NetworkIcon from '@lucide/svelte/icons/network';
import PackageIcon from '@lucide/svelte/icons/package';
import RadioIcon from '@lucide/svelte/icons/radio';
import RouteIcon from '@lucide/svelte/icons/route';
import ScrollTextIcon from '@lucide/svelte/icons/scroll-text';
import ServerIcon from '@lucide/svelte/icons/server';
import ShieldIcon from '@lucide/svelte/icons/shield';
import SlidersIcon from '@lucide/svelte/icons/sliders-horizontal';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import TerminalIcon from '@lucide/svelte/icons/terminal';
import UserCogIcon from '@lucide/svelte/icons/user-cog';
import UsersIcon from '@lucide/svelte/icons/users';
import WandSparklesIcon from '@lucide/svelte/icons/wand-sparkles';
import WifiIcon from '@lucide/svelte/icons/wifi';

import type { Component } from 'svelte';

type Leaf = { href: string; label: string; icon: Component; config?: string };
export type NavItem = Leaf | { label: string; icon: Component; children: Leaf[] };
export type NavGroup = { group: string; items: NavItem[] };

/** `config` is the uci config a page edits: the sidebar marks pages and groups whose config has staged changes. */
export const nav: NavGroup[] = [
	{
		group: 'Setup',
		items: [{ href: '/setup', label: 'Quick setup', icon: WandSparklesIcon }]
	},
	{
		group: 'Status',
		items: [
			{ href: '/', label: 'Overview', icon: ActivityIcon },
			{ href: '/traffic', label: 'Realtime graphs', icon: ChartLineIcon },
			{ href: '/connections', label: 'Connections', icon: CableIcon },
			{ href: '/processes', label: 'Processes', icon: CpuIcon },
			{
				label: 'Logs',
				icon: ScrollTextIcon,
				children: [
					{ href: '/log', label: 'System log', icon: ScrollTextIcon },
					{ href: '/kernel', label: 'Kernel log', icon: TerminalIcon }
				]
			},
			{ href: '/channels', label: 'Channel analysis', icon: RadioIcon }
		]
	},
	{
		group: 'Network',
		items: [
			{ href: '/internet', label: 'Internet connection', icon: GlobeIcon, config: 'network' },
			{ href: '/wifi', label: 'Wi-Fi', icon: WifiIcon, config: 'wireless' },
			{ href: '/devices', label: 'Devices', icon: UsersIcon },
			{ href: '/dhcp', label: 'DHCP and DNS', icon: BlocksIcon, config: 'dhcp' },
			{
				label: 'Routing and ports',
				icon: RouteIcon,
				children: [
					{ href: '/interfaces', label: 'Interfaces', icon: NetworkIcon, config: 'network' },
					{ href: '/routing', label: 'Routing', icon: RouteIcon, config: 'network' },
					{ href: '/switch', label: 'Switch', icon: NetworkIcon, config: 'network' }
				]
			},
			{
				label: 'Firewall',
				icon: ShieldIcon,
				children: [
					{ href: '/firewall', label: 'Rules and zones', icon: ShieldIcon, config: 'firewall' },
					{ href: '/nat', label: 'NAT rules', icon: ArrowLeftRightIcon, config: 'firewall' },
					{ href: '/ipsets', label: 'IP sets', icon: ListIcon, config: 'firewall' },
					{ href: '/custom-rules', label: 'Custom rules', icon: ShieldIcon }
				]
			},
			{ href: '/diagnostics', label: 'Diagnostics', icon: StethoscopeIcon }
		]
	},
	{
		group: 'Services',
		items: [
			{ href: '/services', label: 'Services', icon: ServerIcon },
			{ href: '/doh', label: 'HTTPS DNS proxy', icon: GlobeLockIcon, config: 'https-dns-proxy' },
			{ href: '/bandwidth', label: 'Bandwidth', icon: GaugeIcon }
		]
	},
	{
		group: 'System',
		items: [
			{ href: '/system', label: 'System', icon: SlidersIcon, config: 'system' },
			{ href: '/admin', label: 'Administration', icon: UserCogIcon, config: 'dropbear' },
			{ href: '/software', label: 'Software', icon: PackageIcon },
			{ href: '/cron', label: 'Scheduled tasks', icon: ClockIcon },
			{ href: '/mounts', label: 'Mount points', icon: HardDriveIcon },
			{ href: '/keys', label: 'Repository keys', icon: KeyRoundIcon },
			{ href: '/backup', label: 'Backup', icon: ArchiveIcon },
			{ href: '/leds', label: 'LEDs', icon: LightbulbIcon, config: 'system' }
		]
	}
];

export const leaves = (item: NavItem): Leaf[] => ('children' in item ? item.children : [item]);
export const allLeaves = nav.flatMap((g) => g.items.flatMap(leaves));
export const titles: Record<string, string> = Object.fromEntries(
	allLeaves.map((i) => [i.href, i.label])
);
