<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import DataTable from '$lib/components/data-table.svelte';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import { Button } from '$lib/components/ui/button';
	import { bytes } from '$lib/format';
	import { poll } from '$lib/poll.svelte';
	import { repoKeys } from '$lib/system';
	import { addRepoKey, removeRepoKey, validKey, validKeyName } from '$lib/write';

	const keys = poll('Repository keys', repoKeys, 60000);
	const fields: FormField[] = [
		{ key: 'name', label: 'File name', hint: 'Letters, digits, . _ - and ending in .pem or .pub' },
		{ key: 'key', label: 'Public key', type: 'textarea', hint: 'Paste the whole key, from BEGIN PUBLIC KEY to END PUBLIC KEY' }
	];
	let open = $state(false);
	let del = $state<string | null>(null);
	let delOpen = $state(false);

	async function add(v: Record<string, string | boolean>) {
		const name = String(v.name).trim();
		if (!validKeyName(name) || !validKey(String(v.key))) {
			toast.error('Check the file name and that the key is a public key');
			throw new Error('invalid');
		}
		if (keys.data?.some((x) => x.name === name)) {
			toast.error('A key with that file name already exists');
			throw new Error('invalid');
		}
		try {
			await addRepoKey(name, String(v.key));
			toast.success('Key added');
			keys.refresh();
		} catch (e) {
			toast.error('Write denied (write access not installed?)');
			throw e;
		}
	}
	const askDelete = (id: string) => {
		del = id;
		delOpen = true;
	};
	async function remove() {
		const name = del;
		if (!name) return;
		try {
			await removeRepoKey(name);
			toast.success('Key removed');
			keys.refresh();
		} catch {
			toast.error('Write denied (write access not installed?)');
		}
	}
</script>

<div class="grid gap-2">
	<div class="flex justify-end"><Button size="sm" onclick={() => (open = true)}>Add key</Button></div>
	<DataTable
		rows={keys.data?.map((k) => ({ ...k, id: k.name, size: bytes(k.size) }))}
		empty="No repository keys."
		columns={[
			{ key: 'name', label: 'Key file', class: 'font-mono text-xs' },
			{ key: 'size', label: 'Size' },
			{ key: 'id', label: '' }
		]}
	>
		{#snippet cell(row, key)}
			{#if key === 'id'}
				<Button variant="ghost" size="sm" onclick={() => askDelete(row.id)}>Remove</Button>
			{:else}{row[key as keyof typeof row]}{/if}
		{/snippet}
	</DataTable>
	<p class="max-w-xl text-sm text-muted-foreground">
		apk only installs packages signed by one of these keys. Removing the official key stops installs and updates.
	</p>
</div>

<FormDialog bind:open title="Add repository key" {fields} initial={{ name: '', key: '' }} onsave={add} />
<Confirm
	bind:open={delOpen}
	title={`Remove ${del ?? 'this key'}?`}
	description="Takes effect immediately, not staged. Packages signed only by this key can no longer be installed or updated."
	action="Remove"
	onconfirm={remove}
/>
