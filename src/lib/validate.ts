const octet = '(25[0-5]|2[0-4]\\d|1?\\d?\\d)';
const addr = `${octet}(\\.${octet}){3}`;
/** IPv4 address, each octet 0-255. */
export const ipv4 = new RegExp(`^${addr}$`);
/** IPv4 address with an optional /0-/32 prefix. */
export const ipv4Cidr = new RegExp(`^${addr}(/(3[0-2]|[12]?\\d))?$`);

/** A DNS label dnsmasq accepts as a host name: letters, digits, hyphens, not at the ends, up to 63. */
export const hostLabel = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/i;
/** A device name turned into a usable host name, or undefined when nothing usable is left. */
export const toHostLabel = (name: string) => {
	const v = name
		.trim()
		.replace(/[\s_.]+/g, '-')
		.replace(/[^a-z0-9-]/gi, '')
		.replace(/^-+|-+$/g, '')
		.slice(0, 63);
	return hostLabel.test(v) ? v : undefined;
};
