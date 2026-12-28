import { parseStatus, type RouterStatus } from './router-status';

const NULL_SESSION = '0'.repeat(32);
const KEY = 'ubus_rpc_session';

type Reply = { result?: [number, unknown?]; error?: { code: number; message: string } };

export class UbusError extends Error {
	constructor(
		readonly code: number,
		message: string
	) {
		super(message);
	}
}

const read = () => {
	try {
		return sessionStorage.getItem(KEY);
	} catch {
		return null;
	}
};

// Reactive login state: the layout shows the login form whenever this is false.
export const auth = $state({ ok: read() !== null });

const setSession = (sid: string | null) => {
	try {
		if (sid) sessionStorage.setItem(KEY, sid);
		else sessionStorage.removeItem(KEY);
	} catch {} // private mode: session just lasts until reload
	auth.ok = sid !== null;
};

let sid = read();
let seq = 0;

const post = (
	session: string,
	object: string,
	method: string,
	args: object,
	signal?: AbortSignal
) =>
	fetch('/ubus', {
		method: 'POST',
		headers: { 'Content-Type': 'application/json' },
		body: JSON.stringify({
			jsonrpc: '2.0',
			id: ++seq,
			method: 'call',
			params: [session, object, method, args]
		}),
		signal
	});

/** Asks the router whether the internet answers. Works before sign-in. The router's own probe can take 6 s. */
export async function routerStatus(): Promise<RouterStatus> {
	try {
		const res = await post(NULL_SESSION, 'nyx', 'internet', {}, AbortSignal.timeout(8000));
		return res.ok ? parseStatus(await res.json()) : 'no-response';
	} catch {
		return 'no-response';
	}
}

async function rpc(
	session: string,
	object: string,
	method: string,
	args: object
): Promise<unknown> {
	const res = await post(session, object, method, args);
	if (!res.ok) throw new UbusError(res.status, `HTTP ${res.status}`);
	const reply: Reply = await res.json();
	// Expired/denied comes back either as JSON-RPC error -32002 or as result code 6.
	if (reply.error?.code === -32002 || reply.result?.[0] === 6)
		throw new UbusError(6, 'Access denied');
	if (reply.error) throw new UbusError(reply.error.code, reply.error.message);
	const [code, data] = reply.result ?? [-1];
	if (code !== 0) throw new UbusError(code, `ubus code ${code}`);
	return data;
}

export async function login(password: string) {
	const data = (await rpc(NULL_SESSION, 'session', 'login', { username: 'root', password })) as {
		ubus_rpc_session: string;
	};
	sid = data.ubus_rpc_session;
	setSession(sid);
}

/** The current session id, for the few endpoints outside JSON-RPC (config backup download). */
export const sessionId = () => sid;

export function logout() {
	sid = null;
	setSession(null);
}

async function sessionAlive() {
	try {
		await rpc(sid ?? NULL_SESSION, 'system', 'board', {});
		return true;
	} catch {
		return false;
	}
}

/** Authenticated ubus call. A lost session flips `auth.ok`, which shows the login form. */
export async function call<T>(object: string, method: string, args: object = {}): Promise<T> {
	if (!sid) throw new UbusError(6, 'Not logged in');
	try {
		return (await rpc(sid, object, method, args)) as T;
	} catch (e) {
		// Code 6 also means "this one method is not allowed": only a dead session logs out.
		if (e instanceof UbusError && e.code === 6 && !(await sessionAlive())) logout();
		throw e;
	}
}
