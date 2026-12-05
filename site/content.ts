import { format, hub, padlock, phone, query, rebuild, router } from '@lucasmarkes/hairline';

/** Each feature's Hairline figure (MIT, @lucasmarkes/hairline): a line drawing that answers the pointer. */
type Figure = typeof router;

export const features: { title: string; text: string; badge?: string; figure: Figure }[] = [
	{
		title: 'Plain labels, raw values on demand',
		text: '"Drop silently" instead of DROP. Switch on Advanced mode and every page and the router\'s own names appear; Basic mode keeps the menu short.',
		figure: format
	},
	{
		title: 'Safe edits',
		text: 'Changes are staged, applied with an automatic rollback, and only stick after you confirm. A change that cuts you off undoes itself.',
		figure: padlock
	},
	{
		title: 'Says what to fix',
		text: 'A connection check walks from the cable to a name lookup and stops at the first problem. A settings check lists open admin ports, WPS left on, weak Wi-Fi and more, with a staged one-click fix.',
		figure: query
	},
	{
		title: 'Everyday jobs',
		text: 'A guest network in one click, a QR code to join, pause a device or give it a bedtime, Wi-Fi off at night, DMZ, a change history with undo, and recent events on the overview.',
		figure: phone
	},
	{
		title: 'See your whole network',
		text: 'A live map from the internet to every device: bands, channels, signal in plain words, mesh satellites. Click any device for its speed, data used and open connections.',
		figure: hub
	},
	{
		title: 'Light on the router',
		text: 'About 2 MB on flash and no backend of its own: it talks to the built-in /ubus JSON-RPC API.',
		figure: router
	},
	{
		title: 'Built from standard parts',
		text: 'SvelteKit with the static adapter, Tailwind v4 and shadcn-svelte. Static files, served by the router you already have.',
		figure: rebuild
	}
];

export const shots = [
	{
		src: '/screenshots/wifiqr.jpg',
		alt: 'Nyx Wi-Fi page with a QR code to join a network',
		caption: 'A QR code to join any Wi-Fi network.'
	},
	{
		src: '/screenshots/devices.jpg',
		alt: 'Nyx devices page',
		caption: 'Who is connected, and a pause or bedtime for each device.'
	},
	{
		src: '/screenshots/topology.jpg',
		alt: 'Nyx network map',
		caption: 'A map of internet, router, bands and devices.'
	},
	{
		src: '/screenshots/graphs.jpg',
		alt: 'Nyx realtime graphs',
		caption: 'Realtime graphs of traffic, load and connections.'
	}
];

export const install = `wget -O /etc/apk/keys/nyx.rsa.pub https://ossaidqadri.github.io/nyx-openwrt/nyx.rsa.pub
echo https://ossaidqadri.github.io/nyx-openwrt/packages.adb >> /etc/apk/repositories.d/customfeeds.list
apk update && apk add nyx-ui nyx-ui-write`;
