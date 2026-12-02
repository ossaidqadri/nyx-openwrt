import { pendingConfigs } from './uci-write';

/** Shared list of configs with staged changes; the layout banner reads it. */
export const changes = $state<{ configs: string[] }>({ configs: [] });
export const refreshChanges = async () => {
	try {
		changes.configs = await pendingConfigs();
	} catch {
		changes.configs = [];
	}
};
