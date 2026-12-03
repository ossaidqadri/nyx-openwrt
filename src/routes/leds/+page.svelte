<script lang="ts">
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { ledTrigger } from '$lib/labels';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { leds } from '$lib/system';
	import { deleteOption, setOptions } from '$lib/uci-write';

	const l = poll('LEDs', leds, 60000);
	const fields: FormField[] = [
		{ key: 'name', label: 'Name' },
		{ key: 'trigger', label: 'Trigger', hint: 'For example none, default-on, netdev, switch0, phy0tpt' },
		{ key: 'dev', label: 'Device', hint: 'For the netdev trigger, for example phy0-ap0' },
		{ key: 'mode', label: 'Mode', hint: 'For netdev: link tx rx, separated by spaces' }
	];
	let open = $state(false);
	let id = $state('');
	let initial = $state<Record<string, string | boolean>>({});

	const edit = (r: { id: string; name: string; trigger: string; dev: string; mode: string }) => {
		id = r.id;
		initial = { name: r.name, trigger: r.trigger, dev: r.dev, mode: r.mode };
		open = true;
	};
	const save = (v: Record<string, string | boolean>) =>
		stage(async () => {
			await setOptions('system', id, { name: String(v.name), trigger: String(v.trigger) });
			for (const k of ['dev', 'mode'] as const) {
				const val = String(v[k]).trim();
				if (val) await setOptions('system', id, { [k]: k === 'mode' ? val.split(/\s+/) : val });
				else await deleteOption('system', id, k).catch(() => {});
			}
		});
</script>

<DataTable
	rows={l.data?.map((x) => ({ ...x, what: ledTrigger(x.trigger, x.dev, x.mode) }))}
	columns={[
		{ key: 'name', label: 'Name', class: 'font-medium' },
		{ key: 'sysfs', label: 'LED', class: 'font-mono text-xs' },
		{ key: 'what', label: 'Lights when' },
		{ key: 'id', label: '' }
	]}
>
	{#snippet cell(row, key)}
		{#if key === 'id'}
			<Button variant="ghost" size="sm" onclick={() => edit(row)}>Edit</Button>
		{:else}{row[key as keyof typeof row]}{/if}
	{/snippet}
</DataTable>

<FormDialog bind:open title="Edit LED" {fields} {initial} onsave={save} />
