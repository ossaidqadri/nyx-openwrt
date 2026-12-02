<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { systemInfo } from '$lib/system';
	import { ofType, uci } from '$lib/uci';
	import { setOptions } from '$lib/uci-write';
	import { reboot } from '$lib/write';

	const s = poll('System', systemInfo, 60000);
	let open = $state(false);
	const fields: FormField[] = [
		{ key: 'hostname', label: 'Hostname' },
		{ key: 'zonename', label: 'Timezone name', hint: 'For example Asia/Karachi' },
		{ key: 'timezone', label: 'Timezone rule', hint: 'POSIX form, for example PKT-5' }
	];
	let editOpen = $state(false);
	let initial = $state<Record<string, string | boolean>>({});
	let section = '';
	async function edit() {
		const s = ofType(await uci('system'), 'system')[0];
		section = s?.name ?? '';
		initial = {
			hostname: String(s?.v.hostname ?? ''),
			zonename: String(s?.v.zonename ?? ''),
			timezone: String(s?.v.timezone ?? '')
		};
		editOpen = true;
	}
	async function save(v: Record<string, string | boolean>) {
		if (!/^[A-Za-z0-9]([A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(String(v.hostname))) {
			toast.error('Hostname: letters, digits and hyphens only');
			throw new Error('invalid');
		}
		await stage(() =>
			setOptions('system', section, {
				hostname: String(v.hostname),
				zonename: String(v.zonename),
				timezone: String(v.timezone)
			})
		);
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
