export type ScanEncryption = {
	enabled?: boolean;
	description?: string;
	wpa?: number[];
	authentication?: string[];
	wep?: unknown;
};

/**
 * Turns an iwinfo scan entry's encryption into the uci value a client section needs to join it.
 * iwinfo on 25.12 sends only enabled/wpa/authentication (no description), so a missing description
 * must not read as open. '' means the router cannot join it from here (WEP, 802.1X).
 */
export function scanSecurity(e: ScanEncryption | undefined): { uci: string; text: string } {
	if (!e || e.enabled === false) return { uci: 'none', text: 'Open' };
	if (e.enabled === undefined) {
		// Older iwinfo: only a description string.
		const d = (e.description ?? 'none').toLowerCase();
		const uci =
			d.includes('none') || d.includes('open')
				? 'none'
				: d.includes('wpa3') && !d.includes('wpa2')
					? 'sae'
					: 'psk2';
		return { uci, text: e.description ?? 'Open' };
	}
	const auth = e.authentication ?? [];
	const wpa = (e.wpa ?? []).map((n) => (n === 1 ? 'WPA' : `WPA${n}`)).join('/');
	const text = e.description ?? (e.wep ? 'WEP' : `${wpa} ${auth.join('/').toUpperCase()}`.trim());
	if (auth.includes('psk')) return { uci: 'psk2', text };
	if (auth.includes('sae')) return { uci: 'sae', text };
	return { uci: '', text };
}
