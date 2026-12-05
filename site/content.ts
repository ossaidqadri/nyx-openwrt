import { format, hub, padlock, query } from '@lucasmarkes/hairline';

/** A Hairline figure (MIT, @lucasmarkes/hairline): a line drawing that plays and answers the pointer. */
export type Figure = typeof format;

/** The reasons to try it, one per screen, each with one figure. Plain promise first, proof under it. */
export const stories: { title: string; text: string; proof: string; figure: Figure }[] = [
	{
		title: 'Reads like English',
		text: 'LuCI says ACCEPT, DROP and wan. Nyx says "Allow", "Drop silently" and "Internet". Every page is in plain words, and Advanced mode shows the raw names when you want them.',
		proof: 'Same settings, same router, words you already know.',
		figure: format
	},
	{
		title: "You can't lock yourself out",
		text: 'Every change is staged first and applied with an automatic rollback. If a new setting cuts you off, the router puts the old one back by itself. Undo any change later from its history.',
		proof: 'Change the Wi-Fi from your laptop without the fear.',
		figure: padlock
	},
	{
		title: "It tells you what's wrong",
		text: 'One button walks from the cable to a name lookup and stops at the first broken step, in plain words. A settings check flags WPS left on, open admin ports and weak Wi-Fi, each with a one-click fix.',
		proof: '"The internet is down" becomes the actual reason.',
		figure: query
	},
	{
		title: 'See every device at a glance',
		text: 'A live map from the internet to each phone and laptop: which band, how strong the signal, mesh satellites included. Click a device for its speed, data used and open connections.',
		proof: 'Find the slow device without reading a table of MACs.',
		figure: hub
	}
];

/** Everything else, as one short list. */
export const extras = [
	'Guest Wi-Fi in one click',
	'QR code to join',
	'Pause a device or give it a bedtime',
	'Wi-Fi off at night',
	'DMZ and port forwards',
	'Realtime graphs',
	'Bandwidth per device',
	'Recent events',
	'Backup and restore'
];

export const shots = [
	{
		src: '/screenshots/wifiqr.webp',
		alt: 'Nyx Wi-Fi page with a QR code to join a network',
		caption: 'A QR code to join any Wi-Fi network.'
	},
	{
		src: '/screenshots/devices.webp',
		alt: 'Nyx devices page',
		caption: 'Who is connected, and a pause or bedtime for each device.'
	},
	{
		src: '/screenshots/topology.webp',
		alt: 'Nyx network map',
		caption: 'A map of internet, router, bands and devices.'
	},
	{
		src: '/screenshots/graphs.webp',
		alt: 'Nyx realtime graphs',
		caption: 'Realtime graphs of traffic, load and connections.'
	}
];

export const install = `wget -O /etc/apk/keys/nyx.rsa.pub https://ossaidqadri.github.io/nyx-openwrt/nyx.rsa.pub
echo https://ossaidqadri.github.io/nyx-openwrt/packages.adb >> /etc/apk/repositories.d/customfeeds.list
apk update && apk add nyx-ui nyx-ui-write`;
