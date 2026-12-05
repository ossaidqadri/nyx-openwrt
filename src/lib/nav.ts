import ArrowLeftRightIcon from '@lucide/svelte/icons/arrow-left-right';
import BookUserIcon from '@lucide/svelte/icons/book-user';
import BrickWallIcon from '@lucide/svelte/icons/brick-wall';
import CalendarClockIcon from '@lucide/svelte/icons/calendar-clock';
import ChartColumnIcon from '@lucide/svelte/icons/chart-column';
import ChartLineIcon from '@lucide/svelte/icons/chart-line';
import CpuIcon from '@lucide/svelte/icons/cpu';
import DatabaseBackupIcon from '@lucide/svelte/icons/database-backup';
import EthernetPortIcon from '@lucide/svelte/icons/ethernet-port';
import FileCodeIcon from '@lucide/svelte/icons/file-code';
import GlobeIcon from '@lucide/svelte/icons/globe';
import GlobeLockIcon from '@lucide/svelte/icons/globe-lock';
import HardDriveIcon from '@lucide/svelte/icons/hard-drive';
import HistoryIcon from '@lucide/svelte/icons/history';
import KeyRoundIcon from '@lucide/svelte/icons/key-round';
import LayersIcon from '@lucide/svelte/icons/layers';
import LayoutDashboardIcon from '@lucide/svelte/icons/layout-dashboard';
import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
import LogsIcon from '@lucide/svelte/icons/logs';
import MonitorSmartphoneIcon from '@lucide/svelte/icons/monitor-smartphone';
import NetworkIcon from '@lucide/svelte/icons/network';
import PackageIcon from '@lucide/svelte/icons/package';
import RadarIcon from '@lucide/svelte/icons/radar';
import RadioTowerIcon from '@lucide/svelte/icons/radio-tower';
import RefreshCwIcon from '@lucide/svelte/icons/refresh-cw';
import RocketIcon from '@lucide/svelte/icons/rocket';
import RouteIcon from '@lucide/svelte/icons/route';
import ScrollTextIcon from '@lucide/svelte/icons/scroll-text';
import ServerCogIcon from '@lucide/svelte/icons/server-cog';
import SettingsIcon from '@lucide/svelte/icons/settings';
import ShieldCheckIcon from '@lucide/svelte/icons/shield-check';
import ShieldUserIcon from '@lucide/svelte/icons/shield-user';
import SignpostIcon from '@lucide/svelte/icons/signpost';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import TerminalIcon from '@lucide/svelte/icons/terminal';
import WaypointsIcon from '@lucide/svelte/icons/waypoints';
import WifiIcon from '@lucide/svelte/icons/wifi';
import WorkflowIcon from '@lucide/svelte/icons/workflow';

import type { Component } from 'svelte';

type Leaf = { href: string; label: string; icon: Component; config?: string };
export type NavItem = Leaf | { label: string; icon: Component; children: Leaf[] };
export type NavGroup = { group: string; items: NavItem[] };

/** `config` is the uci config a page edits: the sidebar marks pages and groups whose config has staged changes. */
export const nav: NavGroup[] = [
	{
		group: 'Setup',
		items: [{ href: '/setup', label: 'Quick setup', icon: RocketIcon }]
	},
	{
		group: 'Status',
		items: [
			{ href: '/', label: 'Overview', icon: LayoutDashboardIcon },
			{ href: '/traffic', label: 'Realtime graphs', icon: ChartLineIcon },
			{ href: '/connections', label: 'Connections', icon: ArrowLeftRightIcon },
			{ href: '/processes', label: 'Processes', icon: CpuIcon },
			{
				label: 'Logs',
				icon: LogsIcon,
				children: [
					{ href: '/log', label: 'System log', icon: ScrollTextIcon },
					{ href: '/kernel', label: 'Kernel log', icon: TerminalIcon }
				]
			},
			{ href: '/channels', label: 'Channel analysis', icon: RadarIcon }
		]
	},
	{
		group: 'Network',
		items: [
			{ href: '/internet', label: 'Internet connection', icon: GlobeIcon, config: 'network' },
			{ href: '/wifi', label: 'Wi-Fi', icon: WifiIcon, config: 'wireless' },
			{ href: '/devices', label: 'Devices', icon: MonitorSmartphoneIcon },
			{ href: '/topology', label: 'Network map', icon: WorkflowIcon },
			{ href: '/mesh', label: 'Mesh', icon: RadioTowerIcon, config: 'meshkeeper' },
			{ href: '/dhcp', label: 'DHCP and DNS', icon: BookUserIcon, config: 'dhcp' },
			{
				label: 'Routing and ports',
				icon: WaypointsIcon,
				children: [
					{ href: '/interfaces', label: 'Interfaces', icon: EthernetPortIcon, config: 'network' },
					{ href: '/routing', label: 'Routing', icon: RouteIcon, config: 'network' },
					{ href: '/switch', label: 'Switch', icon: NetworkIcon, config: 'network' }
				]
			},
			{
				label: 'Firewall',
				icon: BrickWallIcon,
				children: [
					{
						href: '/firewall',
						label: 'Rules and zones',
						icon: ShieldCheckIcon,
						config: 'firewall'
					},
					{ href: '/nat', label: 'NAT rules', icon: SignpostIcon, config: 'firewall' },
					{ href: '/ipsets', label: 'IP sets', icon: LayersIcon, config: 'firewall' },
					{ href: '/custom-rules', label: 'Custom rules', icon: FileCodeIcon }
				]
			},
			{ href: '/diagnostics', label: 'Diagnostics', icon: StethoscopeIcon }
		]
	},
	{
		group: 'Services',
		items: [
			{ href: '/services', label: 'Services', icon: ServerCogIcon },
			{ href: '/doh', label: 'HTTPS DNS proxy', icon: GlobeLockIcon, config: 'https-dns-proxy' },
			{ href: '/bandwidth', label: 'Bandwidth', icon: ChartColumnIcon }
		]
	},
	{
		group: 'System',
		items: [
			{ href: '/system', label: 'System', icon: SettingsIcon, config: 'system' },
			{ href: '/admin', label: 'Administration', icon: ShieldUserIcon, config: 'dropbear' },
			{ href: '/updates', label: 'Updates', icon: RefreshCwIcon },
			{ href: '/software', label: 'Software', icon: PackageIcon },
			{ href: '/cron', label: 'Scheduled tasks', icon: CalendarClockIcon },
			{ href: '/mounts', label: 'Mount points', icon: HardDriveIcon },
			{ href: '/keys', label: 'Repository keys', icon: KeyRoundIcon },
			{ href: '/history', label: 'Change history', icon: HistoryIcon },
			{ href: '/backup', label: 'Backup', icon: DatabaseBackupIcon },
			{ href: '/leds', label: 'LEDs', icon: LightbulbIcon, config: 'system' }
		]
	}
];

export const leaves = (item: NavItem): Leaf[] => ('children' in item ? item.children : [item]);
export const allLeaves = nav.flatMap((g) => g.items.flatMap(leaves));
export const titles: Record<string, string> = Object.fromEntries(
	allLeaves.map((i) => [i.href, i.label])
);

/**
 * Basic mode shows only these pages; Advanced shows all of them. The one list decides it, so adding a page
 * needs no flag. A hidden page still opens by its direct address.
 */
const BASIC = new Set([
	'Quick setup',
	'Overview',
	'Realtime graphs',
	'Internet connection',
	'Wi-Fi',
	'Devices',
	'Network map',
	'Diagnostics',
	'Bandwidth',
	'System',
	'Updates',
	'Administration',
	'Change history',
	'Backup'
]);
const inBasic = (l: Leaf) => BASIC.has(l.label);
export function navFor(advanced: boolean): NavGroup[] {
	if (advanced) return nav;
	return nav
		.map((g) => ({
			...g,
			items: g.items.filter((i) => ('children' in i ? i.children.some(inBasic) : inBasic(i)))
		}))
		.filter((g) => g.items.length);
}
