import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig, loadEnv } from 'vite';
import pkg from './package.json' with { type: 'json' };

export default defineConfig(({ mode }) => {
	// ROUTER=<ip or host> in .env.local (or the environment) points the dev proxy at your router.
	const env = { ...loadEnv(mode, process.cwd(), ''), ...process.env };
	// `vite build --mode demo` is the public demo: simulated router in the browser, written to build-demo/.
	const demo = mode === 'demo';
	const router = env.ROUTER ?? '192.168.1.1';
	// MOCK=1 (bun run dev:mock) sends /ubus to scripts/mock-ubus.ts instead, so writes never reach a router.
	const proxy = env.MOCK
		? { target: `http://127.0.0.1:${env.MOCK_PORT ?? 8099}` }
		: { target: `https://${router}`, secure: false, changeOrigin: true };
	return {
		// The UI ships as the apk, so the version baked in at build is the installed one.
		define: { __NYX_VERSION__: JSON.stringify(pkg.version) },
		plugins: [
			tailwindcss(),
			sveltekit({
				compilerOptions: {
					runes: ({ filename }) =>
						filename.split(/[/\\]/).includes('node_modules') ? undefined : true
				},
				adapter: adapter({
					fallback: 'index.html',
					...(demo && { pages: 'build-demo', assets: 'build-demo' })
				}),
				alias: { $lib: 'src/lib' },
				paths: { base: '/nyx' },
				router: { type: 'hash' }
			})
		],
		server: {
			// Routers use self-signed certs; a same-origin /ubus means no CORS change on the router.
			proxy: { '/ubus': proxy }
		}
	};
});
