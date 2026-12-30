<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { devices } from '$lib/api';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Badge } from '$lib/components/ui/badge';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { DMZ, dmzValues, findDmz } from '$lib/dmz';
	import { poll, SETTINGS_MS } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { uci } from '$lib/uci';
	import { addSection, deleteSection, setOptions } from '$lib/uci-write';
	import { ipv4 } from '$lib/validate';

	const fw = poll('Firewall', () => uci('firewall'), SETTINGS_MS);
	const devs = poll('Devices', devices, 60000);
	const dmz = $derived(fw.data && findDmz(fw.data));
	const ip = $derived(dmz ? String(dmz.v.dest_ip ?? '') : '');
	const on = $derived(!!dmz && dmz.v.enabled !== '0');
	const who = $derived(devs.data?.find((d) => d.ip === ip)?.name || ip);

	let open = $state(false);
	const fields = $derived<FormField[]>([
		{
			key: 'device',
			label: 'Device',
			type: 'select',
			options: [
				...(devs.data ?? []).filter((d) => d.ip).map((d) => ({ value: d.ip, label: `${d.name || d.mac} (${d.ip})` })),
				{ value: '', label: 'Another address…' }
			]
		},
		{ key: 'ip', label: 'Address', hint: 'Only when the device is not in the list. Give it a fixed address in DHCP first.' }
	]);

	async function save(v: Record<string, string | boolean>) {
		const to = String(v.ip).trim() || String(v.device);
		if (!ipv4.test(to)) {
			toast.error('Pick a device or type its IPv4 address');
			throw new Error('invalid');
		}
		await stage(() => (dmz ? setOptions('firewall', DMZ, dmzValues(to)) : addSection('firewall', 'redirect', dmzValues(to), DMZ)));
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>DMZ</Card.Title>
		<Card.Description>
			Sends everything from the internet that no port forward claims to one device, for a game console
			or a server that needs many ports. That device is then exposed to the whole internet: use port
			forwards when you can. Services on the router itself that wait for incoming traffic without a port
			forward, such as ZeroTier, may fall back to slower relays while the DMZ is on.
		</Card.Description>
		<Card.Action>
			{#if on}<Badge>On: {who}</Badge>{:else}<Badge variant="outline">Off</Badge>{/if}
		</Card.Action>
	</Card.Header>
	<Card.Footer class="gap-2">
		<Button size="sm" onclick={() => (open = true)}>{dmz ? 'Change device' : 'Turn on'}</Button>
		{#if dmz}
			<Button size="sm" variant="ghost" onclick={() => stage(() => deleteSection('firewall', DMZ), 'DMZ off staged. Press Apply.')}>Turn off</Button>
		{/if}
	</Card.Footer>
</Card.Root>

<FormDialog
	bind:open
	title="DMZ device"
	{fields}
	initial={{ device: ip || (devs.data?.find((d) => d.ip)?.ip ?? ''), ip: '' }}
	onsave={save}
/>
