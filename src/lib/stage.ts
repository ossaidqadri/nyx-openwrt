import { toast } from 'svelte-sonner';
import { refreshChanges } from './changes.svelte';

/** Runs uci writes, then refreshes the pending banner. Toasts a clear error when writes are denied. */
export async function stage(
	fn: () => Promise<unknown>,
	done = 'Staged. Press Apply in the banner to make it live.'
) {
	try {
		await fn();
		await refreshChanges();
		toast.success(done);
	} catch {
		toast.error('Write denied (write access not installed?)');
		throw new Error('write failed');
	}
}
