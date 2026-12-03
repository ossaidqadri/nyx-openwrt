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

export const nav = [
	{
		group: 'Status',
		items: [
			{ href: '/', label: 'Overview', icon: ActivityIcon },
			{ href: '/traffic', label: 'Realtime graphs', icon: ChartLineIcon },
			{ href: '/connections', label: 'Connections', icon: CableIcon },
			{ href: '/processes', label: 'Processes', icon: CpuIcon },
			{ href: '/log', label: 'System log', icon: ScrollTextIcon },
			{ href: '/kernel', label: 'Kernel log', icon: TerminalIcon },
			{ href: '/channels', label: 'Channel analysis', icon: RadioIcon },
			{ href: '/routing', label: 'Routing', icon: RouteIcon }
		]
	},
	{
		group: 'Network',
		items: [
			{ href: '/setup', label: 'Quick setup', icon: WandSparklesIcon },
			{ href: '/internet', label: 'Internet connection', icon: GlobeIcon },
			{ href: '/interfaces', label: 'Interfaces', icon: NetworkIcon },
			{ href: '/wifi', label: 'Wi-Fi', icon: WifiIcon },
			{ href: '/devices', label: 'Devices', icon: UsersIcon },
			{ href: '/dhcp', label: 'DHCP and DNS', icon: BlocksIcon },
			{ href: '/firewall', label: 'Firewall', icon: ShieldIcon },
			{ href: '/nat', label: 'NAT rules', icon: ArrowLeftRightIcon },
			{ href: '/ipsets', label: 'IP sets', icon: ListIcon },
			{ href: '/custom-rules', label: 'Custom rules', icon: ShieldIcon },
			{ href: '/switch', label: 'Switch', icon: NetworkIcon },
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
			{ href: '/mounts', label: 'Mount points', icon: HardDriveIcon },
			{ href: '/keys', label: 'Repository keys', icon: KeyRoundIcon },
			{ href: '/backup', label: 'Backup', icon: ArchiveIcon },
			{ href: '/leds', label: 'LEDs', icon: LightbulbIcon }
		]
	}
] as const;

export const titles: Record<string, string> = Object.fromEntries(
	nav.flatMap((g) => g.items.map((i) => [i.href, i.label]))
);
