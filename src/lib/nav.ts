import ActivityIcon from '@lucide/svelte/icons/activity';
import BlocksIcon from '@lucide/svelte/icons/blocks';
import CableIcon from '@lucide/svelte/icons/cable';
import ChartLineIcon from '@lucide/svelte/icons/chart-line';
import ClockIcon from '@lucide/svelte/icons/clock';
import CpuIcon from '@lucide/svelte/icons/cpu';
import GaugeIcon from '@lucide/svelte/icons/gauge';
import GlobeLockIcon from '@lucide/svelte/icons/globe-lock';
import LightbulbIcon from '@lucide/svelte/icons/lightbulb';
import NetworkIcon from '@lucide/svelte/icons/network';
import PackageIcon from '@lucide/svelte/icons/package';
import RadioIcon from '@lucide/svelte/icons/radio';
import RouteIcon from '@lucide/svelte/icons/route';
import ScrollTextIcon from '@lucide/svelte/icons/scroll-text';
import ServerIcon from '@lucide/svelte/icons/server';
import ShieldIcon from '@lucide/svelte/icons/shield';
import SlidersIcon from '@lucide/svelte/icons/sliders-horizontal';
import StethoscopeIcon from '@lucide/svelte/icons/stethoscope';
import UserCogIcon from '@lucide/svelte/icons/user-cog';
import UsersIcon from '@lucide/svelte/icons/users';
import WifiIcon from '@lucide/svelte/icons/wifi';

export const nav = [
	{
		group: 'Status',
		items: [
			{ href: '/', label: 'Overview', icon: ActivityIcon },
			{ href: '/traffic', label: 'Realtime graphs', icon: ChartLineIcon },
			{ href: '/connections', label: 'Connections', icon: CableIcon },
			{ href: '/processes', label: 'Processes', icon: CpuIcon },
			{ href: '/log', label: 'System log', icon: ScrollTextIcon },
			{ href: '/channels', label: 'Channel analysis', icon: RadioIcon },
			{ href: '/routing', label: 'Routing', icon: RouteIcon },
			{ href: '/firewall', label: 'Firewall', icon: ShieldIcon }
		]
	},
	{
		group: 'Network',
		items: [
			{ href: '/interfaces', label: 'Interfaces', icon: NetworkIcon },
			{ href: '/wifi', label: 'Wi-Fi', icon: WifiIcon },
			{ href: '/devices', label: 'Devices', icon: UsersIcon },
			{ href: '/dhcp', label: 'DHCP and DNS', icon: BlocksIcon },
			{ href: '/diagnostics', label: 'Diagnostics', icon: StethoscopeIcon }
		]
	},
	{
		group: 'Services',
		items: [
			{ href: '/services', label: 'Services', icon: ServerIcon },
			{ href: '/doh', label: 'HTTPS DNS proxy', icon: GlobeLockIcon },
			{ href: '/bandwidth', label: 'Bandwidth', icon: GaugeIcon }
		]
	},
	{
		group: 'System',
		items: [
			{ href: '/system', label: 'System', icon: SlidersIcon },
			{ href: '/admin', label: 'Administration', icon: UserCogIcon },
			{ href: '/software', label: 'Software', icon: PackageIcon },
			{ href: '/cron', label: 'Scheduled tasks', icon: ClockIcon },
			{ href: '/leds', label: 'LEDs', icon: LightbulbIcon }
		]
	}
] as const;

export const titles: Record<string, string> = Object.fromEntries(
	nav.flatMap((g) => g.items.map((i) => [i.href, i.label]))
);
