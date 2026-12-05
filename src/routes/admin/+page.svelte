<script lang="ts">
	import { toast } from 'svelte-sonner';
	import FormDialog, { type FormField } from '$lib/components/form-dialog.svelte';
	import KvCard from '$lib/components/kv-card.svelte';
	import TextEditor from '$lib/components/text-editor.svelte';
	import { Button } from '$lib/components/ui/button';
	import { poll } from '$lib/poll.svelte';
	import { stage } from '$lib/stage';
	import { admin } from '$lib/system';
	import { deleteOption, setOptions } from '$lib/uci-write';
	import { setPassword, writeFile } from '$lib/write';

	const a = poll('Administration', admin, 60000);
	const fields: FormField[] = [
		{ key: 'pw', label: 'New password', type: 'password' },
		{ key: 'pw2', label: 'Confirm password', type: 'password' }
	];
	const sshFields: FormField[] = [
		{ key: 'Port', label: 'Port' },
		{ key: 'Interface', label: 'Listen interface', hint: 'Empty listens on all interfaces' },
		{ key: 'PasswordAuth', label: 'Allow password login', type: 'switch' },
		{ key: 'RootPasswordAuth', label: 'Allow root password login', type: 'switch' }
	];
	let sshOpen = $state(false);
	let sshInitial = $state<Record<string, string | boolean>>({});
	const editSsh = () => {
		const d = a.data?.dropbear;
		if (!d) return;
		sshInitial = {
			Port: d.port,
			Interface: d.interface,
			PasswordAuth: d.passwordAuth,
			RootPasswordAuth: d.rootPasswordAuth
		};
		sshOpen = true;
	};
	async function saveSsh(v: Record<string, string | boolean>) {
		const id = a.data?.dropbear.id;
		if (!id) return;
		if (!/^\d{1,5}$/.test(String(v.Port))) {
			toast.error('Port must be a number');
			throw new Error('invalid');
		}
		await stage(async () => {
			await setOptions('dropbear', id, {
				Port: String(v.Port),
				PasswordAuth: v.PasswordAuth ? 'on' : 'off',
				RootPasswordAuth: v.RootPasswordAuth ? 'on' : 'off'
			});
			const iface = String(v.Interface).trim();
			if (iface) await setOptions('dropbear', id, { Interface: iface });
			else await deleteOption('dropbear', id, 'Interface').catch(() => {});
		});
	}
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
	<KvCard title="SSH access" description="Remote login (Dropbear)" rows={a.data?.ssh} />
	<KvCard title="Web interface" description="This admin page (uhttpd)" rows={a.data?.web} />
	<div class="md:col-span-2">
		<TextEditor
			title="SSH authorized keys"
			description="One public key per line"
			value={a.data?.keys ?? undefined}
			warning="Removing the key you log in with locks you out of SSH. Keep another way in before saving."
			onsave={saveKeys}
		/>
	</div>
	<div class="flex gap-2">
		<Button variant="outline" onclick={editSsh}>Edit SSH access</Button>
		<Button variant="outline" onclick={() => (open = true)}>Change root password</Button>
	</div>
</div>

<FormDialog bind:open title="Change root password" {fields} initial={{ pw: '', pw2: '' }} onsave={changePassword} saveLabel="Change password" />
<FormDialog bind:open={sshOpen} title="Edit SSH access" fields={sshFields} initial={sshInitial} onsave={saveSsh} />
