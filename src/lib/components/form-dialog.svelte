<script lang="ts" module>
	export type FormField = {
		key: string;
		label: string;
		type?: 'text' | 'password' | 'select' | 'switch' | 'multi' | 'textarea'; // multi is a space-separated string of the checked values
		options?: { value: string; label: string }[];
		hint?: string;
	};
</script>

<script lang="ts">
	import { Button } from '$lib/components/ui/button';
	import { Checkbox } from '$lib/components/ui/checkbox';
	import * as Dialog from '$lib/components/ui/dialog';
	import * as Field from '$lib/components/ui/field';
	import { Input } from '$lib/components/ui/input';
	import { Label } from '$lib/components/ui/label';
	import * as NativeSelect from '$lib/components/ui/native-select';
	import { Switch } from '$lib/components/ui/switch';
	import { Textarea } from '$lib/components/ui/textarea';

	let {
		open = $bindable(false),
		title,
		fields,
		initial,
		onsave,
		saveLabel = 'Stage change'
	}: {
		open?: boolean;
		title: string;
		fields: FormField[];
		initial: Record<string, string | boolean>;
		onsave: (values: Record<string, string | boolean>) => void | Promise<void>;
		/** For forms that write straight away instead of staging. */
		saveLabel?: string;
	} = $props();

	let v = $state<Record<string, string | boolean>>({});
	$effect(() => {
		if (open) v = { ...initial };
	});
	const tokens = (k: string) => String(v[k] ?? '').split(/\s+/).filter(Boolean);
	const flip = (k: string, o: string, on: boolean) => {
		const set = new Set(tokens(k));
		if (on) set.add(o);
		else set.delete(o);
		v[k] = [...set].join(' ');
	};
	/** A stored value the list does not offer (for example `tcp udp`) stays selectable instead of being silently replaced. */
	const withCurrent = (options: { value: string; label: string }[] = [], cur: unknown) =>
		typeof cur === 'string' && cur && !options.some((o) => o.value === cur) ? [...options, { value: cur, label: cur }] : options;
	let busy = $state(false);
	async function save() {
		busy = true;
		try {
			await onsave(v);
			open = false;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog.Root bind:open>
	<Dialog.Content>
		<Dialog.Header><Dialog.Title>{title}</Dialog.Title></Dialog.Header>
		<div class="max-h-[60dvh] overflow-y-auto pr-1">
		<Field.Group>
			{#each fields as f (f.key)}
				<Field.Field>
					<Field.Label for={f.key}>{f.label}</Field.Label>
					{#if f.type === 'switch'}
						<Switch id={f.key} checked={v[f.key] === true} onCheckedChange={(c) => (v[f.key] = c)} />
					{:else if f.type === 'multi'}
						<div class="grid gap-2">
							{#each f.options ?? [] as o (o.value)}
								<Label class="gap-2 font-normal">
									<Checkbox
										checked={tokens(f.key).includes(o.value)}
										onCheckedChange={(c) => flip(f.key, o.value, c === true)}
									/>
									{o.label}
								</Label>
							{/each}
						</div>
					{:else if f.type === 'select'}
						<NativeSelect.Root id={f.key} bind:value={v[f.key] as string}>
							{#each withCurrent(f.options, v[f.key]) as o (o.value)}
								<NativeSelect.Option value={o.value}>{o.label}</NativeSelect.Option>
							{/each}
						</NativeSelect.Root>
					{:else if f.type === 'textarea'}
						<Textarea id={f.key} rows={6} class="font-mono text-xs" bind:value={v[f.key] as string} />
					{:else}
						<Input id={f.key} type={f.type ?? 'text'} bind:value={v[f.key] as string} />
					{/if}
					{#if f.hint}<Field.Description>{f.hint}</Field.Description>{/if}
				</Field.Field>
			{/each}
		</Field.Group>
		</div>
		<Dialog.Footer>
			<Button variant="outline" onclick={() => (open = false)}>Cancel</Button>
			<Button disabled={busy} onclick={save}>{saveLabel}</Button>
		</Dialog.Footer>
	</Dialog.Content>
</Dialog.Root>
