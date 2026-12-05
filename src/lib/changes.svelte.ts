import { toast } from 'svelte-sonner';
import { pendingChanges, recordHistory } from './history-store';
import { apply, dnsWorks, pendingConfigs, rollbackSeconds } from './uci-write';

/** Shared list of configs with staged changes; the layout banner reads it. */
/** `gen` bumps whenever staged or applied config may have changed, so polling pages re-read it at once. */
export const changes = $state<{ configs: string[]; gen: number }>({ configs: [], gen: 0 });
let generation = 0;
export const refreshChanges = async () => {
	changes.gen = ++generation; // plain counter: reading changes.gen here would loop the banner's effect
	try {
		changes.configs = await pendingConfigs();
	} catch {
		changes.configs = [];
	}
};

/** The one apply path: the top bar and the Quick setup wizard both call this, so rollback and the DNS check always run. */
export async function applyPending() {
	const configs = [...changes.configs];
	const raw = await pendingChanges().catch(() => ({}));
	await apply(rollbackSeconds(configs));
	await recordHistory(raw); // only after the router confirmed: a rolled-back apply is not history
	if (
		configs.some((c) => ['dhcp', 'https-dns-proxy', 'network'].includes(c)) &&
		!(await dnsWorks())
	) {
		toast.error(
			'Applied, but DNS lookups on the router now fail. Check HTTPS DNS proxy and DHCP and DNS.',
			{ duration: 15000 }
		);
	}
}
