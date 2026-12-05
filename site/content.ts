export const features: { title: string; text: string; badge?: string }[] = [
	{
		title: 'Plain labels, raw values on demand',
		text: '"Drop silently" instead of DROP. Switch on Advanced mode and every page and the router\'s own names appear; Basic mode keeps the menu short.'
	},
	{
		title: 'Safe edits',
		text: 'Changes are staged, applied with an automatic rollback, and only stick after you confirm. A change that cuts you off undoes itself.'
	},
	{
		title: 'Says what to fix',
		text: 'A connection check walks from the cable to a name lookup and stops at the first problem. A settings check lists open admin ports, WPS left on, weak Wi-Fi and more, with a staged one-click fix.'
	},
	{
		title: 'Everyday jobs',
		text: 'A QR code to join the Wi-Fi, pause a device or set a bedtime, a map of who is on which band, and a change history with undo.'
	},
	{
		title: 'Light on the router',
		text: 'About 1.5 MB on flash and no backend of its own: it talks to the built-in /ubus JSON-RPC API.'
	},
	{
		title: 'Built from standard parts',
		text: 'SvelteKit with the static adapter, Tailwind v4 and shadcn-svelte. Static files, served by the router you already have.'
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
