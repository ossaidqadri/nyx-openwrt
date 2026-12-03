const octet = '(25[0-5]|2[0-4]\\d|1?\\d?\\d)';
const addr = `${octet}(\\.${octet}){3}`;
/** IPv4 address, each octet 0-255. */
export const ipv4 = new RegExp(`^${addr}$`);
/** IPv4 address with an optional /0-/32 prefix. */
export const ipv4Cidr = new RegExp(`^${addr}(/(3[0-2]|[12]?\\d))?$`);
