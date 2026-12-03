import { pendingConfigs } from './uci-write';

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
