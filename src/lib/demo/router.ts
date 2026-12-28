// Simulated router: in-memory uci with staging, apply with a rollback timer, and confirm.
// Used by scripts/mock-ubus.ts (dev) and the public demo build. All data is made up and it only
// covers the calls Nyx makes; it is not a faithful rpcd.
type Opts = Record<string, string | string[]>;
type Sec = { '.name': string; '.type': string; '.index': number } & Opts;
type Conf = Record<string, Sec>;

const seed = (c: Record<string, [string, string, Opts][]>) =>
	Object.fromEntries(
		Object.entries(c).map(([cfg, secs]) => [
			cfg,
			Object.fromEntries(
				secs.map(([name, type, o], i) => [
					name,
					{ '.name': name, '.type': type, '.index': i, ...o }
				])
			)
		])
	) as Record<string, Conf>;

let live = seed({
	'https-dns-proxy': [
		['config', 'main', { force_dns: '1' }],
		[
			'i1',
			'https-dns-proxy',
			{
				resolver_url: 'https://security.cloudflare-dns.com/dns-query',
				listen_port: '5053',
				bootstrap_dns: '1.1.1.2,1.0.0.2'
			}
		]
	],
	wireless: [
		['radio0', 'wifi-device', { type: 'mac80211', channel: '36', band: '5g', htmode: 'VHT80' }],
		['radio1', 'wifi-device', { type: 'mac80211', channel: '6', band: '2g' }],
		[
			'wifinet0',
			'wifi-iface',
			{
				device: 'radio0',
				mode: 'ap',
				ssid: 'Home-5G',
				encryption: 'sae-mixed',
				key: 'demo-pass-123',
				network: 'lan'
			}
		],
		[
			'wifinet1',
			'wifi-iface',
			{
				device: 'radio1',
				mode: 'ap',
				ssid: 'Home-2.4G',
				wps_pushbutton: '1',
				encryption: 'sae-mixed',
				key: 'demo-pass-123',
				network: 'lan'
			}
		],
		[
			'wifinet2',
			'wifi-iface',
			{
				device: 'radio1',
				mode: 'sta',
				ssid: 'Neighbour-WiFi',
				encryption: 'psk2',
				key: 'demo-pass-123',
				network: 'wwan'
			}
		]
	],
	dhcp: [
		[
			'dnsmasq0',
			'dnsmasq',
			{
				domain: 'lan',
				domainneeded: '1',
				rebind_protection: '1',
				cachesize: '1000',
				server: ['1.1.1.1']
			}
		],
		['lan', 'dhcp', { interface: 'lan', start: '100', limit: '150', leasetime: '12h' }],
		['h1', 'host', { name: 'printer', mac: '00:11:22:33:44:55', ip: '192.168.1.50' }],
		['h2', 'host', { name: 'Hallway-AP', mac: '02:00:00:00:00:30', ip: '192.168.1.2', nyx_ap: '1' }]
	],
	firewall: [
		[
			'd0',
			'defaults',
			{
				input: 'REJECT',
				output: 'ACCEPT',
				forward: 'REJECT',
				synflood_protect: '1',
				drop_invalid: '1'
			}
		],
		[
			'z1',
			'zone',
			{ name: 'lan', input: 'ACCEPT', output: 'ACCEPT', forward: 'ACCEPT', network: ['lan'] }
		],
		[
			'z2',
			'zone',
			{
				name: 'wan',
				input: 'REJECT',
				output: 'ACCEPT',
				forward: 'REJECT',
				masq: '1',
				mtu_fix: '1',
				network: ['wan', 'wwan']
			}
		],
		[
			'z3',
			'zone',
			{ name: 'guest', input: 'REJECT', output: 'ACCEPT', forward: 'REJECT', network: ['guest'] }
		],
		['f1', 'forwarding', { src: 'guest', dest: 'lan' }],
		[
			'r1',
			'redirect',
			{
				name: 'web',
				src: 'wan',
				dest: 'lan',
				proto: 'tcp',
				src_dport: '8080',
				dest_ip: '192.168.1.50',
				dest_port: '80',
				target: 'DNAT'
			}
		],
		['t1', 'rule', { name: 'Allow-Ping', src: 'wan', proto: 'icmp', target: 'ACCEPT' }],
		[
			'n1',
			'nat',
			{ name: 'Masq-guest', src: 'wan', src_ip: '192.168.2.0/24', target: 'MASQUERADE' }
		],
		[
			's1',
			'ipset',
			{
				name: 'blocklist',
				family: 'ipv4',
				match: ['src_ip'],
				entry: ['203.0.113.7', '198.51.100.0/24']
			}
		]
	],
	network: [
		['sw0', 'switch', { name: 'switch0', reset: '1', enable_vlan: '1' }],
		['sv1', 'switch_vlan', { device: 'switch0', vlan: '1', ports: '2 3 4 5 0t' }],
		['sv2', 'switch_vlan', { device: 'switch0', vlan: '2', ports: '1 0t' }],
		[
			'lan',
			'interface',
			{ proto: 'static', device: 'br-lan', ipaddr: '192.168.1.1', netmask: '255.255.255.0' }
		],
		['wan', 'interface', { proto: 'dhcp', device: 'eth0.2' }],
		[
			'r1',
			'route',
			{
				interface: 'lan',
				target: '10.9.0.0',
				netmask: '255.255.0.0',
				gateway: '192.168.1.254',
				metric: '10'
			}
		]
	],
	meshkeeper: [['main', 'controller', { auto_wps: '1', steering: 'log', ssid_suffix: ' Ext' }]],
	dropbear: [['main', 'dropbear', { Port: '22', PasswordAuth: 'off', RootPasswordAuth: 'off' }]],
	system: [
		['sys', 'system', { hostname: 'Demo-Router', zonename: 'UTC', timezone: 'UTC0' }],
		['ntp', 'timeserver', { server: ['0.pool.ntp.org'] }],
		['led1', 'led', { name: 'LAN', sysfs: 'green:lan', trigger: 'switch0' }]
	]
});
const files: Record<string, string> = {
	'/etc/crontabs/root': '0 4 * * * /sbin/reboot\n',
	'/etc/dropbear/authorized_keys': 'ssh-ed25519 AAAAmock demo@mock\n',
	'/etc/board.json': JSON.stringify({
		switch: {
			switch0: {
				ports: [
					{ num: 0, device: 'eth0' },
					{ num: 2, role: 'lan', index: 1 },
					{ num: 3, role: 'lan', index: 2 },
					{ num: 4, role: 'lan', index: 3 },
					{ num: 5, role: 'lan', index: 4 },
					{ num: 1, role: 'wan' }
				]
			}
		}
	}),
	'/tmp/run/meshkeeper/mesh.json': JSON.stringify({
		agents: [
			{
				online: true,
				ifaces: ['02:00:00:00:00:0f'],
				clients: [{ mac: '02:00:00:00:00:21', rssi: -62, down_mbps: 300, up_mbps: 280 }]
			}
		]
	})
};
const keyFiles: Record<string, string> = {
	'openwrt-25.12.pem': '-----BEGIN PUBLIC KEY-----\nmock\n-----END PUBLIC KEY-----\n'
};
const staged: Record<string, Conf> = {}; // per config, one session is enough for a mock
let backup: typeof live | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const cfg = (n: string) => (staged[n] ??= clone(live[n] ?? {}));
let n = 0;

/** Staged versus live, as rows like rpcd's `uci changes`: add, set, remove. */
const diff = () => {
	const out: Record<string, string[][]> = {};
	for (const k of Object.keys(staged)) {
		const rows: string[][] = [];
		const was = live[k] ?? {};
		const now = staged[k] as Conf;
		const val = (v: string | string[]) => (Array.isArray(v) ? v.join(' ') : v);
		for (const [name, sec] of Object.entries(now)) {
			const old = was[name];
			if (!old) rows.push(['add', name, String(sec['.type'])]);
			for (const [o, v] of Object.entries(sec)) {
				if (o.startsWith('.')) continue;
				if (!old || JSON.stringify(old[o]) !== JSON.stringify(v)) {
					if (Array.isArray(v)) for (const item of v) rows.push(['list-add', name, o, item]);
					else rows.push(['set', name, o, val(v as string | string[])]);
				}
			}
			if (old)
				for (const o of Object.keys(old))
					if (!o.startsWith('.') && !(o in sec)) rows.push(['remove', name, o]);
		}
		for (const name of Object.keys(was)) if (!now[name]) rows.push(['remove', name]);
		const before = Object.keys(was).filter((s) => now[s]);
		const after = Object.keys(now).filter((s) => was[s]);
		if (before.join() !== after.join())
			for (const [i, s] of after.entries()) rows.push(['order', s, String(i)]);
		if (rows.length) out[k] = rows;
	}
	return out;
};

// biome-ignore lint/suspicious/noExplicitAny: mock handlers receive arbitrary JSON-RPC arguments
const methods: Record<string, (a: Record<string, any>) => unknown> = {
	'session.login': () => ({ ubus_rpc_session: 'a'.repeat(32) }),
	'session.access': () => ({ access: true }),
	'nyx.internet': () => ({ online: true }),
	'system.board': () => ({
		hostname: live.system?.sys?.hostname ?? 'mock',
		model: 'Demo Router AC1200',
		board_name: 'demo,router-ac1200',
		system: 'Demo SoC 775 MHz',
		kernel: '6.12.0',
		release: { description: 'OpenWrt 25.12.6 r33311-981c978eff', target: 'demo/generic' }
	}),
	'uci.get': ({ config, section }) => {
		const all = staged[config] ?? live[config] ?? {};
		if (!section) return { values: all };
		if (!all[section]) throw new Error('not found');
		return { values: all[section] };
	},
	'uci.set': ({ config, section, values }) => {
		Object.assign(
			cfg(config)[section] ??
				(() => {
					throw new Error('no section');
				})(),
			values
		);
		return {};
	},
	'uci.add': ({ config, type, name, values }) => {
		const c = cfg(config);
		const id = name ?? `cfg${(++n).toString(16).padStart(6, '0')}`;
		c[id] = { '.name': id, '.type': type, '.index': Object.keys(c).length, ...values };
		return { section: id };
	},
	'uci.delete': ({ config, section, option }) => {
		if (option) delete cfg(config)[section]?.[option];
		else delete cfg(config)[section];
		return {};
	},
	'uci.order': ({ config, sections }) => {
		const c = cfg(config);
		const sorted: Conf = {};
		for (const [i, s] of (sections as string[]).entries())
			if (c[s]) sorted[s] = { ...c[s], '.index': i } as Sec;
		for (const [s, v] of Object.entries(c)) sorted[s] ??= v;
		staged[config] = sorted;
		return {};
	},
	'uci.changes': () => ({ changes: diff() }),
	'uci.revert': ({ config }) => {
		delete staged[config];
		return {};
	},
	'uci.apply': ({ rollback, timeout = 30 }) => {
		backup = clone(live);
		for (const k of Object.keys(staged)) live[k] = clone(staged[k] as Conf);
		for (const k of Object.keys(staged)) delete staged[k];
		if (rollback) {
			timer = setTimeout(() => {
				if (backup) live = backup;
				backup = null;
				console.log('mock: apply NOT confirmed, rolled back');
			}, timeout * 1000);
		}
		return {};
	},
	'uci.confirm': () => {
		clearTimeout(timer);
		backup = null;
		return {};
	},
	'luci-rpc.getWirelessDevices': () => ({
		radio0: {
			interfaces: Object.values(live.wireless ?? {})
				.filter((s) => s['.type'] === 'wifi-iface')
				.map((s, i) => ({
					section: s['.name'],
					ifname:
						s.mode === 'sta'
							? 'phy1-sta0'
							: `phy${s.device === 'radio1' ? 1 : 0}-ap0${i > 1 ? i : ''}`,
					config: s,
					iwinfo:
						s.device === 'radio1'
							? { ssid: s.ssid, channel: 6, frequency: 2437 }
							: { ssid: s.ssid, channel: 36, frequency: 5180 }
				}))
		}
	}),
	'iwinfo.info': ({ device }) =>
		String(device).startsWith('phy1')
			? { frequency: 2437, htmodes: ['HT20', 'HT40'] }
			: { frequency: 5180, htmodes: ['HT20', 'HT40', 'VHT20', 'VHT40', 'VHT80'] },
	'iwinfo.txpowerlist': ({ device }) => ({
		results: [{ dbm: String(device).startsWith('phy1') ? 24 : 23, mw: 200, active: true }]
	}),
	'iwinfo.survey': () => ({
		results: [
			{ mhz: 2437, active_time: 1000, busy_time: 150 },
			{ mhz: 5180, active_time: 1000, busy_time: 10 }
		]
	}),
	'iwinfo.assoclist': ({ device }) => ({
		results:
			device === 'phy0-ap0'
				? [
						{ mac: 'AA:BB:CC:00:00:11', signal: -52, rx: { rate: 866000 }, tx: { rate: 780000 } },
						{ mac: 'AA:BB:CC:00:00:12', signal: -61, rx: { rate: 650000 }, tx: { rate: 585000 } },
						{ mac: 'AA:BB:CC:00:00:13', signal: -67, rx: { rate: 433000 }, tx: { rate: 390000 } },
						// The mesh satellite's backhaul link.
						{ mac: '02:00:00:00:00:0F', signal: -58, rx: { rate: 780000 }, tx: { rate: 866000 } }
					]
				: device === 'phy1-ap0'
					? [{ mac: 'AA:BB:CC:00:00:14', signal: -58, rx: { rate: 144000 }, tx: { rate: 130000 } }]
					: []
	}),
	'file.read': ({ path }) => ({
		data:
			path === '/rom/lib/apk/db/installed'
				? 'P:busybox\nP:dnsmasq\nP:wpad-mbedtls\n'
				: (files[path] ?? '')
	}),
	'file.write': ({ path, data }) => {
		if (String(path).startsWith('/etc/apk/keys/'))
			keyFiles[String(path).split('/').pop() ?? ''] = data;
		else files[path] = data;
		return {};
	},
	'luci.setPassword': () => ({}),
	'luci.getRealtimeStats': ({ mode, device }) => {
		const now = Math.floor(Date.now() / 1000);
		const pts = Array.from({ length: 120 }, (_, i) => now - (119 - i) * 3);
		const wave = (t: number, base: number, amp: number) =>
			Math.max(0, base + amp * Math.sin(t / 40) + amp * 0.4 * Math.sin(t / 7));
		if (mode === 'load')
			return {
				result: pts.map((t) => [t, wave(t, 25, 12), wave(t + 90, 20, 6), wave(t + 200, 18, 3)])
			};
		if (mode === 'conntrack')
			return { result: pts.map((t) => [t, wave(t, 30, 10), wave(t, 90, 25), wave(t, 8, 3)]) };
		let rx = 5e8;
		let tx = 1e8;
		const down = device === 'eth0.2' ? 1.6e6 : 1.1e6;
		return {
			result: pts.map((t) => {
				rx += wave(t, down, down * 0.6);
				tx += wave(t, down / 6, down / 8);
				return [t, rx, 0, tx, 0];
			})
		};
	},
	'luci.getVersion': () => ({ branch: 'mock', revision: '0' }),
	'system.info': () => ({
		uptime: 93784,
		// The router's wall clock: the visitor's own time zone, as a router set to it would report.
		localtime: Math.floor(Date.now() / 1000) - new Date().getTimezoneOffset() * 60,
		load: [6553, 3277, 1638],
		memory: { total: 128e6, available: 61e6 },
		root: { total: 15360, used: 9800, free: 5560 },
		tmp: { total: 61800, used: 2200, free: 59600 }
	}),
	'network.interface.dump': () => ({
		interface: [
			{
				interface: 'lan',
				proto: 'static',
				up: true,
				uptime: 90000,
				device: 'br-lan',
				l3_device: 'br-lan',
				'ipv4-address': [{ address: '192.168.1.1', mask: 24 }]
			},
			{
				interface: 'wan',
				proto: 'dhcp',
				up: true,
				uptime: 90000,
				l3_device: 'eth0.2',
				'ipv4-address': [{ address: '203.0.113.9', mask: 24 }],
				route: [{ target: '0.0.0.0', mask: 0, nexthop: '203.0.113.1' }],
				'dns-server': ['1.1.1.1']
			},
			// IPv6 on the same line shares its device, as on real routers.
			{
				interface: 'wan_6',
				proto: 'dhcpv6',
				up: true,
				uptime: 90000,
				l3_device: 'eth0.2',
				'ipv6-address': [{ address: '2001:db8::9', mask: 64 }],
				route: [{ target: '::', mask: 0, nexthop: 'fe80::1' }]
			},
			{
				interface: 'wwan',
				proto: 'dhcp',
				up: true,
				uptime: 3600,
				device: 'phy1-sta0',
				l3_device: 'phy1-sta0',
				'ipv4-address': [{ address: '192.168.43.20', mask: 24 }]
			}
		]
	}),
	'network.device.status': () => ({
		carrier: true,
		statistics: { rx_bytes: 123456789, tx_bytes: 23456789 }
	}),
	'luci-rpc.getDHCPLeases': () => ({
		dhcp_leases: [
			['printer', '00:11:22:33:44:55', '192.168.1.50'],
			['Living-room-TV', 'AA:BB:CC:00:00:11', '192.168.1.101'],
			['Pixel-8', 'AA:BB:CC:00:00:12', '192.168.1.102'],
			['MacBook-Air', 'AA:BB:CC:00:00:13', '192.168.1.103'],
			['Smart-plug', 'AA:BB:CC:00:00:14', '192.168.1.120'],
			['Tablet', '02:00:00:00:00:21', '192.168.1.130'],
			['Desk-PC', '02:00:00:00:00:31', '192.168.1.140']
		].map(([hostname, macaddr, ipaddr]) => ({ hostname, macaddr, ipaddr, expires: 3600 }))
	}),
	'luci-rpc.getHostHints': () => ({
		'02:00:00:00:00:0f': { name: 'Satellite mesh link' },
		'00:11:22:33:44:55': { name: 'printer', ipv4: '192.168.1.50' },
		'AA:BB:CC:00:00:11': { name: 'Living-room-TV', ipv4: '192.168.1.101' },
		'AA:BB:CC:00:00:12': { name: 'Pixel-8', ipv4: '192.168.1.102' },
		'AA:BB:CC:00:00:13': { name: 'MacBook-Air', ipv4: '192.168.1.103' },
		'AA:BB:CC:00:00:14': { name: 'Smart-plug', ipv4: '192.168.1.120' }
	}),
	'iwinfo.scan': () => ({
		results: [
			{
				ssid: 'Neighbour-Router',
				bssid: 'AA:11:22:33:44:01',
				band: 2,
				channel: 6,
				signal: -52,
				encryption: { enabled: true, wpa: [1, 2], authentication: ['psk'] }
			},
			{
				ssid: 'CoffeeShop',
				bssid: 'AA:11:22:33:44:02',
				band: 5,
				channel: 36,
				signal: -67,
				encryption: { enabled: false }
			}
		]
	}),
	'luci.getProcessList': () => ({ result: [] }),
	'luci.getConntrackList': () => ({ result: [] }),
	'luci.getLEDs': () => ({}),
	'luci.https-dns-proxy.getInitStatus': () => ({}),
	'log.read': () => {
		const now = Date.now();
		const at = (minAgo: number, msg: string, id: number) => ({
			id,
			time: now - minAgo * 60000,
			priority: 30,
			msg
		});
		return {
			log: [
				at(180, "netifd: Interface 'wan' is now up", 1),
				at(95, 'hostapd: phy1-ap0: AP-STA-CONNECTED aa:bb:cc:00:00:14', 2),
				at(
					42,
					"dropbear[1312]: Pubkey auth succeeded for 'root' with ssh-ed25519 key SHA256:demo from 192.168.1.103:51022",
					3
				),
				at(18, 'hostapd: phy0-ap0: AP-STA-DISCONNECTED aa:bb:cc:00:00:12', 4),
				at(6, 'hostapd: phy0-ap0: AP-STA-CONNECTED aa:bb:cc:00:00:12', 5)
			]
		};
	},
	'rpc-sys.packagelist': () => ({
		packages: {
			luci: '1',
			'nyx-ui': '0.27.0-r1',
			'nyx-ui-write': '0.27.0-r1',
			zerotier: '1.16.2-r1'
		}
	}),
	'file.exec': ({ command, params }) => ({
		code:
			command === '/usr/libexec/nyx-fw-apply' && /BAD/.test(files['/tmp/nyx-fw.new'] ?? '') ? 1 : 0,
		stderr:
			command === '/usr/libexec/nyx-fw-apply' && /BAD/.test(files['/tmp/nyx-fw.new'] ?? '')
				? 'Error: syntax error, unexpected BAD'
				: '',
		stdout:
			command === '/sbin/swconfig'
				? [
						'address resolution table',
						'Port 0: MAC AA:BB:CC:00:00:11',
						'Port 1: MAC 02:00:00:00:00:99',
						'Port 2: MAC 00:11:22:33:44:55',
						'Port 4: MAC 02:00:00:00:00:30',
						'Port 4: MAC 02:00:00:00:00:31'
					].join('\n')
				: command === '/usr/bin/apk' && params[0] === 'query'
					? JSON.stringify(
							params
								.filter((n: string) => /^[a-z]/.test(n) && !n.startsWith('name'))
								.map((name: string) => ({ name, 'installed-size': 1500000 }))
						)
					: command === '/usr/bin/apk'
						? [
								'nyx-ui-0.28.0-r1 noarch {nyx-ui} (MIT) [upgradable from: nyx-ui-0.27.0-r1]',
								'nyx-ui-write-0.28.0-r1 noarch {nyx-ui} (MIT) [upgradable from: nyx-ui-write-0.27.0-r1]',
								'zerotier-1.16.4-r1 mips_24kc {zerotier} (BUSL) [upgradable from: zerotier-1.16.2-r1]',
								'dnsmasq-2.93-r4 mips_24kc {dnsmasq} (GPL-2.0) [upgradable from: dnsmasq-2.93-r2]'
							].join('\n')
						: command === '/bin/tar'
							? 'etc/config/network\netc/config/wireless\n'
							: command === '/usr/sbin/nlbw'
								? JSON.stringify({
										columns: ['mac', 'ip', 'rx_bytes', 'tx_bytes'],
										data: [
											['AA:BB:CC:00:00:11', '192.168.1.101', 8.4e9, 2.1e8],
											['AA:BB:CC:00:00:13', '192.168.1.103', 3.2e9, 9.5e8],
											['AA:BB:CC:00:00:12', '192.168.1.102', 1.1e9, 6.3e8],
											['00:11:22:33:44:55', '192.168.1.50', 2.4e7, 1.2e7]
										]
									})
								: command === '/usr/libexec/package-manager-call'
									? params[0] === 'list-installed'
										? JSON.stringify([
												{ name: 'nyx-ui', version: '0.27.0-r1', 'installed-size': 1579056 },
												{ name: 'nyx-ui-write', version: '0.27.0-r1', 'installed-size': 20000 },
												{ name: 'zerotier', version: '1.16.2-r1', 'installed-size': 1400000 }
											])
										: params[0] === 'list-available'
											? JSON.stringify([
													{ name: 'nyx-ui', version: '0.28.0-r1', 'installed-size': 1590000 },
													{ name: 'nyx-ui-write', version: '0.28.0-r1', 'installed-size': 20000 },
													{ name: 'zerotier', version: '1.16.4-r1', 'installed-size': 1410000 },
													{
														name: 'tcpdump',
														version: '4.99',
														description: 'Network packet capture',
														'installed-size': 420000
													},
													{
														name: 'bigdemo',
														version: '1.0',
														description: 'A package too large for the demo flash',
														'installed-size': 6291456
													}
												])
											: JSON.stringify({ code: 0 })
									: command === '/usr/bin/nslookup'
										? 'Name: openwrt.org\nAddress: 203.0.113.80\n'
										: command === '/bin/dmesg'
											? '<5>[    0.000000] Linux version mock\n<6>[    1.250000] mock: booted\n<3>[   12.500000] mock: something failed\n'
											: `mock ${command} ${params.join(' ')}\n`
	}),
	'luci.getMountPoints': () => ({
		result: [
			{ device: '/dev/root', mount: '/rom', size: 4980736, avail: 0, free: 0 },
			{ device: '/dev/mtdblock6', mount: '/overlay', size: 8650752, avail: 3067904, free: 3067904 },
			{ device: 'tmpfs', mount: '/tmp', size: 61800448, avail: 61124608, free: 61124608 }
		]
	}),
	'file.list': () => ({
		entries: Object.keys(keyFiles).map((name) => ({
			name,
			type: 'file',
			size: keyFiles[name]?.length ?? 0
		}))
	}),
	'file.remove': ({ path }) => {
		delete keyFiles[String(path).split('/').pop() ?? ''];
		return {};
	},
	'rc.list': () => ({
		network: { start: 20, enabled: true, running: true },
		dnsmasq: { start: 19, enabled: true, running: true },
		meshkeeper: { start: 99, enabled: true, running: true }
	}),
	'rc.init': (a) => {
		console.log('mock rc init', a);
		return {};
	},
	'system.reboot': () => {
		console.log('mock reboot');
		return {};
	}
};

/** Runs one ubus call. Returns null for an unknown method. Throws nothing: a failing handler gives code 4. */
export function handle(
	obj: string,
	method: string,
	args: Record<string, unknown>
): { code: number; data?: unknown } | null {
	const fn = methods[`${obj}.${method}`];
	if (!fn) return null;
	try {
		return { code: 0, data: fn(args) };
	} catch {
		return { code: 4 };
	}
}
