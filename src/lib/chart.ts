/** Round gridline values from 0 up to `max`, about `want` of them. */
export function valueTicks(max: number, want: number): number[] {
	if (!(max > 0)) return [0];
	const raw = max / want;
	const mag = 10 ** Math.floor(Math.log10(raw));
	const step = mag * ([1, 2, 5].find((m) => m * mag >= raw) ?? 10);
	// Multiply, don't add up: 0.1 + 0.2 would label a line 0.30000000000000004.
	return Array.from({ length: Math.floor(max / step + 1e-9) + 1 }, (_, i) =>
		Number((i * step).toPrecision(12))
	);
}

const STEPS = [5, 10, 15, 30, 60, 120, 300, 600, 900, 1800, 3600].map((s) => s * 1000);
/** Whole clock times (in ms) between two times, at most `most` of them. */
export function timeTicks(from: number, to: number, most: number): number[] {
	const step = STEPS.find((s) => (to - from) / s <= most) ?? Math.ceil((to - from) / most);
	const out: number[] = [];
	for (let t = Math.ceil(from / step) * step; t <= to; t += step) out.push(t);
	return out;
}
