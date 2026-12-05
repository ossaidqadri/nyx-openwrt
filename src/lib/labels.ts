import { tag } from './raw.svelte';

/** Plain-language names for raw router values. One copy, shared by the forms and the read-only views. */

export const security: Record<string, string> = {
	'sae-mixed': 'WPA2/WPA3',
	sae: 'WPA3',
	'psk-mixed': 'WPA/WPA2',
	psk2: 'WPA2',
	psk: 'WPA',
	owe: 'Open (encrypted)',
	none: 'None (open)'
};
export const securityLabel = (e: string) => tag(security[e] ?? e, e);
/** The choices the Wi-Fi form offers, in display order. */
export const securityOptions = ['sae-mixed', 'sae', 'psk2', 'none'].map((value) => ({
	value,
	label: securityLabel(value)
}));

export const protocol: Record<string, string> = {
	static: 'Static address',
	dhcp: 'DHCP client',
	dhcpv6: 'DHCPv6 client',
	pppoe: 'PPPoE',
	none: 'Unmanaged',
	wireguard: 'WireGuard'
};
export const protocolLabel = (p: string) => tag(protocol[p] ?? p, p);

export const policy: Record<string, string> = {
	ACCEPT: 'Allow',
	REJECT: 'Reject',
	DROP: 'Drop silently'
};
export const policyLabel = (p: string) => tag(policy[p] ?? p, p);

const yes = (v: string) => (v === '1' || v === 'on' || v === 'true' ? 'on' : 'off');

/** Firewall defaults, as a labelled row each. Keys not listed here are not shown. */
export const firewallDefault: Record<string, [string, (v: string) => string]> = {
	input: ['Incoming traffic', policyLabel],
	output: ['Outgoing traffic', policyLabel],
	forward: ['Forwarded traffic', policyLabel],
	synflood_protect: ['SYN flood protection', yes],
	drop_invalid: ['Drop invalid packets', yes],
	flow_offloading: ['Software flow offloading', yes],
	flow_offloading_hw: ['Hardware flow offloading', yes]
};

/** dnsmasq options a person recognises; these are the same labels the DNS settings form uses. */
export const dnsmasqOption: Record<string, [string, (v: string) => string]> = {
	domain: ['Local domain', (v) => v],
	cachesize: ['DNS cache size', (v) => v],
	domainneeded: ['Never forward plain names', yes],
	boguspriv: ['Never forward reverse lookups of private ranges', yes],
	rebind_protection: ['Rebind protection', yes],
	authoritative: ['Authoritative DHCP server', yes],
	filter_aaaa: ['Filter IPv6 (AAAA) answers', yes]
};

/** What a mount point is for, by path. Anything unlisted shows no description. */
export const mountPurpose: Record<string, string> = {
	'/': 'Root file system (firmware plus changes)',
	'/rom': 'Read-only firmware image',
	'/overlay': 'Writable flash storage',
	'/tmp': 'Temporary files (in RAM)',
	'/dev': 'Device files (in RAM)'
};

/** LED trigger names as a plain description. The raw trigger stays editable in the form. */
export function ledTrigger(trigger: string, dev: string, mode: string) {
	const t = (s: string) => tag(s, trigger);
	const what = mode ? ` (${mode.split(/\s+/).join(', ')})` : '';
	if (trigger === 'netdev') return t(`Network interface ${dev || '?'}${what}`);
	if (trigger.startsWith('switch')) return t(`Network port${what}`);
	if (trigger === 'default-on') return t('Always on');
	if (trigger === 'none') return t('Off');
	return trigger;
}

/** uci's radio band (`2g`, `5g`, `6g`) as people say it; empty when unknown. */
export const bandLabel = (b: unknown) =>
	b === '2g' ? '2.4 GHz' : b === '5g' ? '5 GHz' : b === '6g' ? '6 GHz' : '';
