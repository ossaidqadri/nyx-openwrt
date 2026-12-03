// Fake ubus for developing the write pages without a router: `bun run dev:mock`.
// In-memory uci with per-session staging, apply with rollback timer, and confirm.
// All data is made up. It is not a faithful rpcd; it only covers what Nyx calls.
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
	wireless: [
		['radio0', 'wifi-device', { type: 'mac80211', channel: '36', band: '5g' }],
		[
			'wifinet0',
			'wifi-iface',
			{
				device: 'radio0',
				mode: 'ap',
				ssid: 'Mock5G',
				encryption: 'sae-mixed',
				key: 'mockpass123',
				network: 'lan'
			}
		],
		[
			'wifinet1',
			'wifi-iface',
			{
				device: 'radio0',
				mode: 'ap',
				ssid: 'MockGuest',
				encryption: 'none',
				network: 'lan',
				disabled: '1'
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
		['h1', 'host', { name: 'printer', mac: '00:11:22:33:44:55', ip: '192.168.1.50' }]
	],
	firewall: [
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
				network: ['wan']
			}
		],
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
		[
			'lan',
			'interface',
			{ proto: 'static', device: 'br-lan', ipaddr: '192.168.1.1', netmask: '255.255.255.0' }
		],
		['wan', 'interface', { proto: 'dhcp', device: 'eth0.2' }]
	],
	dropbear: [['main', 'dropbear', { Port: '22', PasswordAuth: 'off', RootPasswordAuth: 'off' }]],
	system: [
		['sys', 'system', { hostname: 'MockRouter', zonename: 'UTC', timezone: 'UTC0' }],
		['ntp', 'timeserver', { server: ['0.pool.ntp.org'] }],
		['led1', 'led', { name: 'LAN', sysfs: 'green:lan', trigger: 'switch0' }]
	]
});
const files: Record<string, string> = {
	'/etc/crontabs/root': '0 4 * * * /sbin/reboot\n',
	'/etc/dropbear/authorized_keys': 'ssh-ed25519 AAAAmock demo@mock\n'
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

// biome-ignore lint/suspicious/noExplicitAny: mock handlers receive arbitrary JSON-RPC arguments
const methods: Record<string, (a: Record<string, any>) => unknown> = {
	'session.login': () => ({ ubus_rpc_session: 'a'.repeat(32) }),
	'session.access': () => ({ access: true }),
	'system.board': () => ({
		hostname: live.system?.sys?.hostname ?? 'mock',
		model: 'Mock',
		release: { description: 'Mock' }
	}),
	'uci.get': ({ config }) => ({ values: staged[config] ?? live[config] ?? {} }),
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
	'uci.changes': () => ({
		changes: Object.fromEntries(
			Object.keys(staged)
				.filter((k) => JSON.stringify(staged[k]) !== JSON.stringify(live[k]))
				.map((k) => [k, [['set', k]]])
		)
	}),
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
					ifname: `phy0-ap${i}`,
					config: s,
					iwinfo: { ssid: s.ssid, channel: 36, frequency: 5180 }
				}))
		}
	}),
	'iwinfo.assoclist': () => ({ results: [] }),
	'file.read': ({ path }) => ({ data: files[path] ?? '' }),
	'file.write': ({ path, data }) => {
		if (String(path).startsWith('/etc/apk/keys/'))
			keyFiles[String(path).split('/').pop() ?? ''] = data;
		else files[path] = data;
		return {};
	},
	'luci.setPassword': () => ({}),
	'luci.getVersion': () => ({ branch: 'mock', revision: '0' }),
	'system.info': () => ({
		uptime: 93784,
		load: [6553, 3277, 1638],
		memory: { total: 128e6, available: 60e6 },
		root: { total: 15e6, used: 9e6, free: 6e6 },
		tmp: { total: 64e6, used: 2e6, free: 62e6 }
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
			}
		]
	}),
	'network.device.status': () => ({ statistics: { rx_bytes: 123456789, tx_bytes: 23456789 } }),
	'luci-rpc.getDHCPLeases': () => ({
		dhcp_leases: [
			{ hostname: 'printer', macaddr: '00:11:22:33:44:55', ipaddr: '192.168.1.50', expires: 3600 }
		]
	}),
	'luci-rpc.getHostHints': () => ({
		'00:11:22:33:44:55': { name: 'printer', ipv4: '192.168.1.50' }
	}),
	'iwinfo.scan': () => ({ results: [] }),
	'luci.getRealtimeStats': () => ({ result: [] }),
	'luci.getProcessList': () => ({ result: [] }),
	'luci.getConntrackList': () => ({ result: [] }),
	'luci.getLEDs': () => ({}),
	'luci.https-dns-proxy.getInitStatus': () => ({}),
	'log.read': () => ({ log: [] }),
	'rpc-sys.packagelist': () => ({ packages: { luci: '1', 'nyx-mock': '0' } }),
	'file.exec': ({ command, params }) => ({
		code: 0,
		stdout:
			command === '/bin/dmesg'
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
		dnsmasq: { start: 19, enabled: true, running: true }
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

Bun.serve({
	port: Number(process.env.MOCK_PORT ?? 8099),
	async fetch(req) {
		const { id, params } = (await req.json()) as {
			id: number;
			params: [string, string, string, Record<string, unknown>];
		};
		const [, obj, method, args] = params;
		const fn = methods[`${obj}.${method}`];
		const body = fn
			? (() => {
					try {
						return { jsonrpc: '2.0', id, result: [0, fn(args)] };
					} catch {
						return { jsonrpc: '2.0', id, result: [4] };
					}
				})()
			: (() => {
					console.log(`mock: no handler for ${obj}.${method}`);
					return { jsonrpc: '2.0', id, result: [4] };
				})();
		return Response.json(body);
	}
});
console.log(`mock ubus on :${process.env.MOCK_PORT ?? 8099}`);
