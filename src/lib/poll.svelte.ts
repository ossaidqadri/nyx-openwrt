import { toast } from 'svelte-sonner';
import { changes } from './changes.svelte';

/** Runs `fn` now and every `ms` while the tab is visible. Call during component init. Failures toast once per outage. */
export function poll<T>(label: string, fn: () => Promise<T>, ms = 5000) {
	const s = $state<{ data?: T; error: string; refresh: () => void }>({ error: '', refresh() {} });
	$effect(() => {
		void changes.gen; // re-run (and re-read) after any stage, apply or discard
		let timer: ReturnType<typeof setTimeout>;
		let stopped = false;
		const tick = async () => {
			if (document.visibilityState === 'visible') {
				try {
					s.data = await fn();
					s.error = '';
				} catch (e) {
					const msg = e instanceof Error ? e.message : String(e);
					if (!s.error) toast.error(`${label}: ${msg}`, { id: label });
					s.error = msg;
				}
			}
			if (!stopped) timer = setTimeout(tick, ms);
		};
		const onVisible = () => {
			if (document.visibilityState === 'visible') {
				clearTimeout(timer);
				tick();
			}
		};
		s.refresh = () => {
			clearTimeout(timer);
			tick();
		};
		tick();
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			stopped = true;
			clearTimeout(timer);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});
	return s;
}
