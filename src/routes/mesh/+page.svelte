<script lang="ts">
	import { toast } from 'svelte-sonner';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import { mesh } from '$lib/mesh';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { setOptions } from '$lib/uci-write';
	import { serviceAction } from '$lib/write';

	const m = poll('Mesh', mesh, 5000);
	const word = (dbm?: number) => (dbm == null ? 'measuring' : `${dbm} dBm (${dbm >= -65 ? 'good' : dbm >= -75 ? 'fair' : 'weak'})`);

	const fields: FormField[] = [
		{ key: 'auto_wps', label: 'Reconnect a satellite after a power cut', type: 'switch', hint: 'Opens the router\'s WPS window for a few minutes when a known satellite is searching' },
		{
			key: 'steering',
			label: 'Suggest the better router to devices',
			type: 'select',
			options: [
				{ value: '0', label: 'Off' },
				{ value: 'log', label: 'Only log what it would do' },
				{ value: '1', label: 'On' }
			],
			hint: 'Needs the satellite to share the main Wi-Fi name (no suffix)'
		}
	];
	let open = $state(false);
	let initial = $state<Record<string, string | boolean>>({});
	const openForm = () => {
		initial = { auto_wps: m.data?.autoWps ?? true, steering: m.data?.steering ?? '0' };
		open = true;
	};
	const save = (v: Record<string, string | boolean>) =>
		stage(() => setOptions('meshkeeper', 'main', { auto_wps: v.auto_wps ? '1' : '0', steering: String(v.steering) }));

	async function run(action: 'start' | 'stop' | 'enable' | 'disable') {
		try {
			await serviceAction('meshkeeper', action);
			toast.success(`meshkeeper: ${action} done`);
			m.refresh();
		} catch {
			toast.error(`meshkeeper: ${action} failed (write access not installed?)`);
		}
	}
</script>

{#if m.data && !m.data.installed}
	<p class="text-sm text-muted-foreground">
		meshkeeper is not installed. It lets a second router (for example a TP-Link AX12) join as a Wi-Fi satellite without an EasyMesh main router.
	</p>
{:else}
	<div class="grid gap-6">
		<div class="grid gap-2">
			<KvCard
				title="meshkeeper"
				rows={m.data && [
					['Status', m.data.running ? 'Running' : 'Stopped'],
					['Starts at boot', m.data.enabled ? 'yes' : 'no'],
					['Satellites', m.data.running ? (m.data.satellites.length ? m.data.satellites.map((s) => `${s.name}: ${s.online ? `online, link ${word(s.link)}` : 'offline'}`).join('. ') : 'none joined yet') : 'n/a'],
					['Reconnect after power cut', m.data.autoWps ? 'yes' : 'no'],
					['Steering', { '0': 'off', log: 'log only', '1': 'on' }[m.data.steering] ?? m.data.steering]
				]}
			/>
			<div class="flex flex-wrap gap-2">
				<Button variant="outline" size="sm" onclick={() => run(m.data?.running ? 'stop' : 'start')}>{m.data?.running ? 'Stop' : 'Start'}</Button>
				<Button variant="outline" size="sm" onclick={() => run(m.data?.enabled ? 'disable' : 'enable')}>
					{m.data?.enabled ? 'Do not start at boot' : 'Start at boot'}
				</Button>
				<Button variant="outline" size="sm" onclick={openForm}>Settings</Button>
			</div>
		</div>
		<DataTable
			rows={m.data?.clients}
			empty="No wireless devices connected."
			columns={[
				{ key: 'name', label: 'Device', class: 'font-medium' },
				{ key: 'on', label: 'Connected to' },
				{ key: 'signal', label: 'Signal (as that router hears it)' },
				{ key: 'speed', label: 'Speed down / up' }
			]}
		>
			{#snippet cell(row, key)}
				{#if key === 'signal'}
					<Badge variant="outline">{word(row.signal)}</Badge>
				{:else}{row[key as keyof typeof row]}{/if}
			{/snippet}
		</DataTable>
	</div>
	<FormDialog bind:open title="meshkeeper settings" {fields} {initial} onsave={save} />
{/if}
