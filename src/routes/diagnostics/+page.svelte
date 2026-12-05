<script lang="ts">
	import { toast } from 'svelte-sonner';
	import { exec } from '$lib/api';
	import ConnectionCheck from '$lib/components/connection-check.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Input } from '$lib/components/ui/input';
	import * as NativeSelect from '$lib/components/ui/native-select';

	// Each tool is an executable plus its fixed arguments; the host is the only free input and
	// is passed as one argument (no shell), after a strict pattern check.
	const tools: Record<string, { cmd: string; args: string[] }> = {
		Ping: { cmd: '/bin/ping', args: ['-c', '4', '-W', '2'] },
		Traceroute: { cmd: '/bin/traceroute', args: ['-m', '15', '-w', '2'] },
		Nslookup: { cmd: '/usr/bin/nslookup', args: [] }
	};
	let tool = $state('Ping');
	let host = $state('');
	let out = $state('');
	let busy = $state(false);

	async function run() {
		const h = host.trim();
		if (!/^[A-Za-z0-9][A-Za-z0-9.:_-]*$/.test(h)) return toast.error('Enter a host name or IP address');
		const t = tools[tool];
		if (!t) return;
		busy = true;
		out = '';
		const r = await exec(t.cmd, [...t.args, h]);
		busy = false;
		if (!r) return toast.error('Not allowed (permission file not installed?)');
		out = r.stdout || `exit code ${r.code}`;
	}
</script>

<div class="grid gap-4">
<ConnectionCheck />
<Card.Root class="max-w-3xl">
	<Card.Header><Card.Title>Network utilities</Card.Title></Card.Header>
	<Card.Content class="grid gap-3">
		<div class="flex gap-2">
			<NativeSelect.Root bind:value={tool} class="w-40">
				{#each Object.keys(tools) as n (n)}<NativeSelect.Option value={n}>{n}</NativeSelect.Option>{/each}
			</NativeSelect.Root>
			<Input placeholder="example.org or 1.1.1.1" bind:value={host} onkeydown={(e) => e.key === 'Enter' && run()} />
			<Button disabled={busy} onclick={run}>{busy ? 'Running…' : 'Run'}</Button>
		</div>
		{#if out}<pre class="max-h-96 overflow-auto rounded-md bg-muted p-3 font-mono text-xs">{out}</pre>{/if}
	</Card.Content>
</Card.Root>
</div>
