import type { Board } from '$lib/api';

const KEY = 'nyx.router';
export type RouterId = { model: string; hostname: string; release: string };

/** The router's identity as last seen while signed in. The login page can't ask: the router answers nothing before sign-in. */
export function savedRouter(): RouterId | null {
	try {
		return JSON.parse(localStorage.getItem(KEY) ?? 'null');
	} catch {
		return null;
	}
}

export function saveRouter(b: Board) {
	const id: RouterId = { model: b.model, hostname: b.hostname, release: b.release.description };
	localStorage.setItem(KEY, JSON.stringify(id));
}
