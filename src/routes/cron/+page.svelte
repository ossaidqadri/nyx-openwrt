<script lang="ts">
	import TextEditor from '$lib/components/text-editor.svelte';
	import { poll } from '$lib/poll.svelte';
	import { cron, saveCrontab } from '$lib/system';

	const jobs = poll('Scheduled tasks', cron, 60000);
	const save = async (text: string) => {
		await saveCrontab(text);
		jobs.refresh();
	};
</script>

<div class="max-w-3xl">
	<TextEditor
		title="Crontab (root)"
		description="One job per line: minute hour day month weekday command"
		value={jobs.data?.join('\n')}
		warning="This replaces the whole crontab and restarts cron. A wrong line stops that job."
		onsave={save}
	/>
</div>
