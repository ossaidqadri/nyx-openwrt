export type QrNetwork = { ssid: string; encryption: string; key?: string; hidden?: boolean };

/** The characters that end a field in the WIFI: format must be escaped with a backslash. */
const esc = (v: string) => v.replace(/[\x5c;,:"]/g, '\x5c$&');
/** A value made only of hex digits would be read as raw hex bytes, so the format wants it quoted. */
const field = (v: string) => (/^[0-9a-f]+$/i.test(v) ? `"${esc(v)}"` : esc(v));

/** The text a phone camera turns into "join this network": WIFI:T:<type>;S:<name>;P:<password>;H:<hidden>;; */
export function wifiQrString(n: QrNetwork): string {
	const open = !n.key || n.encryption === 'none' || n.encryption === 'owe';
	const type = open ? 'nopass' : n.encryption === 'sae' ? 'SAE' : 'WPA';
	// A 64-hex WPA key is the raw PSK itself: left unquoted so phones use it as bytes, not as a passphrase.
	const key = n.key ?? '';
	const pass = /^[0-9a-f]{64}$/i.test(key) ? key : field(key);
	return `WIFI:T:${type};S:${field(n.ssid)};${open ? '' : `P:${pass};`}${n.hidden ? 'H:true;' : ''};`;
}
