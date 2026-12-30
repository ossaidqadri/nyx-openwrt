// Fake ubus for developing the write pages without a router: `bun run dev:mock`.
// The simulated router itself lives in src/lib/demo/router.ts (shared with the demo build).
import { handle } from '../src/lib/demo/router';

Bun.serve({
	port: Number(process.env.MOCK_PORT ?? 8099),
	async fetch(req) {
		if (req.method !== 'POST') return new Response(null, { status: 404 }); // no event streams: pages keep polling
		const { id, params } = (await req.json()) as {
			id: number;
			params: [string, string, string, Record<string, unknown>];
		};
		const [, obj, method, args] = params;
		const r = handle(obj, method, args);
		if (!r) console.log(`mock: no handler for ${obj}.${method}`);
		return Response.json({
			jsonrpc: '2.0',
			id,
			result: !r ? [4] : r.code === 0 ? [0, r.data] : [r.code]
		});
	}
});
console.log(`mock ubus on :${process.env.MOCK_PORT ?? 8099}`);
