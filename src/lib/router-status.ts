/** What the router says about itself and its internet. `unknown`: it answers, but has no verdict on the internet. */
export type RouterStatus = 'online' | 'no-internet' | 'no-response' | 'unknown';

export function parseStatus(reply: unknown): RouterStatus {
	const { result } = (reply ?? {}) as { result?: [number, { online?: boolean | null }?] };
	const online = result?.[1]?.online;
	return online === true ? 'online' : online === false ? 'no-internet' : 'unknown';
}
