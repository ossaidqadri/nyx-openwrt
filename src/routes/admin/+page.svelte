<script lang="ts">
	import { toast } from 'svelte-sonner';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import TextEditor from '$lib/components/text-editor.svelte';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { admin } from '$lib/system';
	import { setPassword, writeFile } from '$lib/write';

	const a = poll('Administration', admin, 60000);
	const fields: FormField[] = [
		{ key: 'pw', label: 'New password', type: 'password' },
		{ key: 'pw2', label: 'Confirm password', type: 'password' }
	];
	let open = $state(false);

	async function changePassword(v: Record<string, string | boolean>) {
		if (String(v.pw).length < 8 || v.pw !== v.pw2) {
			toast.error('Passwords must match and be at least 8 characters');
			throw new Error('invalid');
		}
		try {
			await setPassword(String(v.pw));
			toast.success('Password changed');
		} catch {
			toast.error('Write denied (write access not installed?)');
			throw new Error('write failed');
		}
	}
	const saveKeys = async (text: string) => {
		await writeFile('/etc/dropbear/authorized_keys', text.endsWith('\n') || !text ? text : `${text}\n`);
		a.refresh();
	};
</script>

<div class="grid gap-4 md:grid-cols-2">
	<KvCard title="SSH access" description="Dropbear" rows={a.data?.ssh} />
	<KvCard title="Web interface" description="uhttpd" rows={a.data?.web} />
	<div class="md:col-span-2">
		<TextEditor
			title="SSH authorized keys"
			description="One public key per line"
			value={a.data?.keys ?? undefined}
			warning="Removing the key you log in with locks you out of SSH. Keep another way in before saving."
			onsave={saveKeys}
		/>
	</div>
	<div><Button variant="outline" onclick={() => (open = true)}>Change root password</Button></div>
</div>

<FormDialog bind:open title="Change root password" {fields} initial={{ pw: '', pw2: '' }} onsave={changePassword} />
