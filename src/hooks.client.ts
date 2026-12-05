// The demo shim is imported only in demo mode, so the router build carries none of it.
export const init = async () => {
	if (import.meta.env.MODE === 'demo') await (await import('$lib/demo/shim')).installDemo();
};
