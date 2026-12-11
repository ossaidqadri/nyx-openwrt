type BoardSwitch = { ports?: { num: number; role?: string; index?: number }[] };

/** `swconfig ... get arl_table` lines (`Port 2: MAC aa:bb:...`) as port numbers by MAC. */
export function parseArl(text: string): Map<string, number> {
	const out = new Map<string, number>();
	for (const m of text.matchAll(/^Port (\d+): MAC ([0-9a-f:]{17})/gim))
		out.set(m[2]?.toLowerCase() ?? '', Number(m[1]));
	return out;
}

/** The LAN ports of each switch in /etc/board.json, by number, with the label printed on the case. */
export function lanPorts(board: { switch?: Record<string, BoardSwitch> }) {
	return Object.entries(board.switch ?? {}).map(([name, s]) => ({
		name,
		labels: new Map(
			(s.ports ?? [])
				.filter((p) => p.role === 'lan')
				.map((p) => [p.num, p.index ? `LAN ${p.index}` : `Port ${p.num}`])
		)
	}));
}
