// Demo build only (see hooks.client.ts): answers /ubus and the cgi-io endpoints from the simulated
// router in this tab, so the public demo needs no server. State lives until the tab reloads.
import { login } from '../ubus.svelte';
import { handle } from './router';

type Rpc = { id: number; params: [string, string, string, Record<string, unknown>] };

/** Unknown calls seen this session, for checking the simulator covers every page. */
export const unhandled = new Set<string>();

const json = (body: unknown) => Response.json(body);

export async function installDemo() {
	const real = window.fetch.bind(window);
	window.fetch = async (input, init) => {
		const url = new URL(input instanceof Request ? input.url : String(input), location.href);
		if (url.pathname === '/ubus') {
			const { id, params } = JSON.parse(String(init?.body)) as Rpc;
			const [, obj, method, args] = params;
			const r = handle(obj, method, args);
			if (!r) unhandled.add(`${obj}.${method}`);
			return json({
				jsonrpc: '2.0',
				id,
				result: !r ? [4] : r.code === 0 ? [0, r.data] : [r.code]
			});
		}
		if (url.pathname === '/cgi-bin/cgi-backup')
			return new Response(new Blob(['demo backup, not a real archive']), {
				headers: { 'content-disposition': 'attachment; filename="backup-demo-router.tar.gz"' }
			});
		if (url.pathname === '/cgi-bin/cgi-upload') return new Response('');
		return real(input, init);
	};
	(window as unknown as { __demoUnhandled: Set<string> }).__demoUnhandled = unhandled;
	await login('demo');
}
