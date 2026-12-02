<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { systemInfo } from '$lib/system';
	import { list, ofType, uci } from '$lib/uci';
	import { deleteOption, setOptions } from '$lib/uci-write';
	import { reboot } from '$lib/write';
	import zones from '$lib/zones.json';

	const s = poll('System', systemInfo, 60000);
	let open = $state(false);
	const fields: FormField[] = [
		{ key: 'hostname', label: 'Hostname' },
		{
			key: 'zonename',
			label: 'Timezone',
			type: 'select',
			options: Object.keys(zones).map((z) => ({ value: z, label: z }))
		},
		{ key: 'description', label: 'Description' },
		{ key: 'notes', label: 'Notes' },
		{ key: 'log_size', label: 'Log buffer size (KB)' },
		{ key: 'ntp', label: 'NTP servers', hint: 'Separated by spaces' }
	];
	let editOpen = $state(false);
	let initial = $state<Record<string, string | boolean>>({});
	let section = '';
	let ntpSection = '';
	async function edit() {
		const all = await uci('system');
		const s = ofType(all, 'system')[0];
		section = s?.name ?? '';
		const ntp = ofType(all, 'timeserver')[0];
		ntpSection = ntp?.name ?? '';
		initial = {
			hostname: String(s?.v.hostname ?? ''),
			zonename: String(s?.v.zonename ?? ''),
			description: String(s?.v.description ?? ''),
			notes: String(s?.v.notes ?? ''),
			log_size: String(s?.v.log_size ?? ''),
			ntp: list(ntp?.v.server).join(' ')
		};
		editOpen = true;
	}
	async function save(v: Record<string, string | boolean>) {
		if (!/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(String(v.hostname))) {
			toast.error('Hostname: letters, digits and hyphens only');
			throw new Error('invalid');
		}
		await stage(async () => {
			await setOptions('system', section, {
				hostname: String(v.hostname),
				zonename: String(v.zonename),
				timezone: (zones as Record<string, string>)[String(v.zonename)] ?? 'UTC0'
			});
			for (const k of ['description', 'notes', 'log_size'] as const) {
				const val = String(v[k]).trim();
				if (val) await setOptions('system', section, { [k]: val });
				else await deleteOption('system', section, k).catch(() => {});
			}
			const servers = String(v.ntp).trim().split(/\s+/).filter(Boolean);
			if (ntpSection && servers.length) await setOptions('system', ntpSection, { server: servers });
		});
	}
	async function run() {
		try {
			await reboot();
			toast.success('Rebooting. The UI reconnects when the router is back.');
		} catch {
			toast.error('Reboot failed (write access not installed?)');
		}
	}
</script>

<div class="grid max-w-xl gap-4">
	<KvCard title="System" rows={s.data?.rows} />
	<div class="flex gap-2">
		<Button variant="outline" onclick={edit}>Edit hostname and timezone</Button>
		<Button variant="destructive" onclick={() => (open = true)}>Reboot</Button>
	</div>
</div>

<FormDialog bind:open={editOpen} title="Edit system settings" {fields} {initial} onsave={save} />
<Confirm
	bind:open
	title="Reboot the router?"
	description="Everything on the network goes offline for about a minute."
	action="Reboot"
	onconfirm={run}
/>
