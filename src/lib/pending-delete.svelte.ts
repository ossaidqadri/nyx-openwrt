/** The "which row is being deleted, is the confirm dialog open" state every list page needs. */
export function pendingDelete() {
	let id = $state<string | null>(null);
	let open = $state(false);
	return {
		get id() {
			return id;
		},
		get open() {
			return open;
		},
		set open(v: boolean) {
			open = v;
		},
		ask(row: string) {
			id = row;
			open = true;
		}
	};
}
