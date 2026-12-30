<script lang="ts">
	import { timeTicks, valueTicks } from '$lib/chart';

	type Point = { t: Date } & Record<string, number | Date>;
	let {
		data,
		series
	}: { data: Point[]; series: { key: string; label: string; color: string }[] } = $props();

	const LEFT = 36;
	const BOTTOM = 20;
	const TOP = 8;
	let w = $state(0);
	let h = $state(0);
	let hover = $state<number | null>(null); // pointer x, so the marker stays put while new points arrive

	const num = (p: Point, key: string) => Number(p[key] ?? 0);
	const from = $derived(data[0]?.t.getTime() ?? 0);
	const to = $derived(data.at(-1)?.t.getTime() ?? 0);
	const max = $derived(Math.max(0, ...data.flatMap((p) => series.map((s) => num(p, s.key)))) || 1);
	const x = $derived((t: number) => LEFT + ((t - from) / (to - from || 1)) * (w - LEFT));
	const y = $derived((v: number) => h - BOTTOM - (v / max) * (h - BOTTOM - TOP));
	const lines = $derived(
		series.map((s) => ({
			...s,
			points: data.map((p) => `${x(p.t.getTime()).toFixed(1)},${y(num(p, s.key)).toFixed(1)}`).join(' ')
		}))
	);
	const at = $derived.by(() => {
		const px = hover;
		if (px === null || !data.length) return;
		const off = (p: Point) => Math.abs(x(p.t.getTime()) - px);
		return data.reduce((a, b) => (off(b) < off(a) ? b : a));
	});
	const time = (t: Date | number) => new Date(t).toLocaleTimeString([], { hour12: false });
	const show = (v: number) => v.toLocaleString([], { maximumFractionDigits: 3 });
	const last = $derived(data.at(-1));
	const move = (e: PointerEvent & { currentTarget: Element }) =>
		(hover = e.clientX - e.currentTarget.getBoundingClientRect().left);
</script>

<div
	role="img"
	aria-label={last ? `Line chart. Latest: ${series.map((s) => `${s.label} ${show(num(last, s.key))}`).join(', ')}` : 'Line chart, no data yet'}
	class="relative aspect-[3/1] min-h-40 w-full touch-pan-y text-xs"
	bind:clientWidth={w}
	bind:clientHeight={h}
	onpointerdown={move}
	onpointermove={move}
	onpointerleave={() => (hover = null)}
>
	{#if w && data.length}
		<svg aria-hidden="true" class="absolute inset-0 size-full overflow-visible fill-muted-foreground">
			{#each valueTicks(max, h > 220 ? 8 : 3) as v (v)}
				<line x1={LEFT} x2={w} y1={y(v)} y2={y(v)} class="stroke-border/50" />
				<text x={LEFT - 6} y={y(v)} text-anchor="end" dominant-baseline="middle">{show(v)}</text>
			{/each}
			{#each timeTicks(from, to, Math.max(1, Math.floor((w - LEFT) / 75))) as t (t)}
				<text x={Math.min(Math.max(x(t), LEFT + 25), w - 25)} y={h - 2} text-anchor="middle">{time(t)}</text>
			{/each}
			{#each lines as l (l.key)}
				<polyline points={l.points} fill="none" stroke={l.color} stroke-width="2" stroke-linejoin="round" />
			{/each}
			{#if at}
				{#each series as s (s.key)}
					<circle cx={x(at.t.getTime())} cy={y(num(at, s.key))} r="4" fill={s.color} />
				{/each}
			{/if}
		</svg>
		{#if at}
			{@const px = x(at.t.getTime())}
			<div
				class="pointer-events-none absolute top-2 grid min-w-32 gap-1.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 shadow-xl"
				style={px > w / 2 ? `right: ${w - px + 12}px` : `left: ${px + 12}px`}
			>
				<div class="font-medium">{time(at.t)}</div>
				{#each series as s (s.key)}
					<div class="flex items-center gap-2">
						<span class="size-2.5 rounded-[2px]" style:background={s.color}></span>
						<span class="text-muted-foreground">{s.label}</span>
						<span class="ml-auto font-mono font-medium tabular-nums">{show(num(at, s.key))}</span>
					</div>
				{/each}
			</div>
		{/if}
	{/if}
</div>
