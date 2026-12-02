<script lang="ts">
	import TextEditor from '$lib/components/text-editor.svelte';
	import { poll } from '$lib/poll.svelte';
	import { cron } from '$lib/system';
	import { serviceAction, writeFile } from '$lib/write';

	const jobs = poll('Scheduled tasks', cron, 60000);
	const save = async (text: string) => {
		await writeFile('/etc/crontabs/root', text.endsWith('\n') || !text ? text : `${text}\n`);
		await serviceAction('cron', 'restart');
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
