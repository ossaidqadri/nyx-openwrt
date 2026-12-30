/**
 * Runs `task` now and again `ms` after it finishes. `now()` replaces a run still in flight, so there is only
 * ever one loop; the task checks `current()` before it stores anything, so a replaced run can't write old data.
 */
export function repeat(task: (current: () => boolean) => Promise<void>, ms: number) {
	let timer: ReturnType<typeof setTimeout>;
	let run = 0;
	const now = async () => {
		clearTimeout(timer);
		const mine = ++run;
		const current = () => mine === run;
		await task(current);
		if (current()) timer = setTimeout(now, ms);
	};
	void now();
	return {
		now: () => void now(),
		stop() {
			run++;
			clearTimeout(timer);
		}
	};
}
