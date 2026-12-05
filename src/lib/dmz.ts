import type { Section } from './uci-values';
import { orderSections } from './uci-write';

/** The one section Nyx owns for the DMZ: everything from the internet that no port forward claims. */
export const DMZ = 'nyx_dmz';

export const dmzValues = (ip: string, enabled = true): Record<string, string> => ({
	name: 'DMZ',
	src: 'wan',
	dest: 'lan',
	proto: 'all',
	target: 'DNAT',
	dest_ip: ip,
	// Devices at home reaching the public address should not land on the DMZ host.
	reflection: '0',
	...(enabled ? {} : { enabled: '0' })
});

export const findDmz = (rules: Section[]) => rules.find((s) => s.name === DMZ);

/**
 * fw4 keeps redirects in config order and the DMZ matches every port, so it has to stay last or it
 * swallows port forwards added after it. `firewall` is the whole config in file order.
 */
export async function keepDmzLast(firewall: Section[]) {
	if (!findDmz(firewall) || firewall.at(-1)?.name === DMZ) return;
	await orderSections('firewall', [
		...firewall.filter((s) => s.name !== DMZ).map((s) => s.name),
		DMZ
	]);
}
