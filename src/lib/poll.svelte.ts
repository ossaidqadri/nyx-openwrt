import { toast } from 'svelte-sonner';
import { changes } from './changes.svelte';
import { onPush, type Topic } from './push';
import { repeat } from './repeat';

/** For polls that only read settings: they re-read after every change made here, so this just catches edits made elsewhere. */
export const SETTINGS_MS = 60000;

/**
 * Runs `fn` now and every `ms` while the tab is visible. Call during component init. Failures toast once per outage.
 * `topics` also re-reads as soon as the router reports such a change; the interval stays as the fallback.
 */
export function poll<T>(label: string, fn: () => Promise<T>, ms = 5000, topics: Topic[] = []) {
	const s = $state<{ data?: T; error: string; refresh: () => void }>({ error: '', refresh() {} });
	$effect(() => {
		void changes.gen; // re-run (and re-read) after any stage, apply or discard
		const loop = repeat(async (current) => {
			if (document.visibilityState !== 'visible') return;
			try {
				const data = await fn();
				if (!current()) return;
				s.data = data;
				s.error = '';
			} catch (e) {
				if (!current()) return;
				const msg = e instanceof Error ? e.message : String(e);
				if (!s.error) toast.error(`${label}: ${msg}`, { id: label });
				s.error = msg;
			}
		}, ms);
		const onVisible = () => {
			if (document.visibilityState === 'visible') loop.now();
		};
		s.refresh = loop.now;
		document.addEventListener('visibilitychange', onVisible);
		const offPush = onPush(topics, loop.now);
		return () => {
			loop.stop();
			offPush();
			document.removeEventListener('visibilitychange', onVisible);
		};
	});
	return s;
}
