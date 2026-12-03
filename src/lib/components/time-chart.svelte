<script lang="ts">
	import { scaleTime } from 'd3-scale';
	import { LineChart } from 'layerchart';
	import * as Chart from '$lib/components/ui/chart';

	type Point = { t: Date } & Record<string, number | Date>;
	let {
		data,
		series
	}: { data: Point[]; series: { key: string; label: string; color: string }[] } = $props();
	const config = $derived(
		Object.fromEntries(series.map((s) => [s.key, { label: s.label, color: s.color }]))
	) satisfies Chart.ChartConfig;
</script>

<Chart.Container {config} class="aspect-[3/1] min-h-40 w-full">
	<LineChart
		{data}
		x="t"
		xScale={scaleTime()}
		series={series.map((s) => ({ key: s.key, label: s.label, color: s.color }))}
		props={{ spline: { strokeWidth: 2 }, xAxis: { format: (d: Date) => d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) } }}
	>
		{#snippet tooltip()}
			<Chart.Tooltip />
		{/snippet}
	</LineChart>
</Chart.Container>
