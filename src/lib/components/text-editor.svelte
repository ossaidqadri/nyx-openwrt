<script lang="ts">
	import { toast } from 'svelte-sonner';
	import Confirm from '$lib/components/confirm.svelte';
	import { Button } from '$lib/components/ui/button';
	import * as Card from '$lib/components/ui/card';
	import { Textarea } from '$lib/components/ui/textarea';

	let {
		title,
		description,
		value,
		warning,
		onsave
	}: {
		title: string;
		description?: string;
		value?: string;
		warning: string;
		onsave: (text: string) => Promise<unknown>;
	} = $props();

	let text = $state('');
	let loaded = $state<string | undefined>();
	$effect(() => {
		// Take the first load, and later loads only while the user hasn't edited.
		if (value !== undefined && (loaded === undefined || text === loaded)) {
			text = value;
			loaded = value;
		}
	});
	let open = $state(false);
	async function save() {
		try {
			await onsave(text);
			loaded = text;
			toast.success('Saved');
		} catch {
			toast.error('Write denied (write access not installed?)');
		}
	}
</script>

<Card.Root>
	<Card.Header>
		<Card.Title>{title}</Card.Title>
		{#if description}<Card.Description>{description}</Card.Description>{/if}
	</Card.Header>
	<Card.Content><Textarea class="min-h-40 font-mono text-xs" bind:value={text} /></Card.Content>
	<Card.Footer class="gap-2">
		<Button disabled={text === loaded} onclick={() => (open = true)}>Save</Button>
		<Button variant="outline" disabled={text === loaded} onclick={() => (text = loaded ?? '')}>Reset</Button>
	</Card.Footer>
</Card.Root>

<Confirm bind:open title={`Save ${title}?`} description={warning} action="Save" onconfirm={save} />
