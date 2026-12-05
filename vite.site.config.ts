// The project page (site/): same SvelteKit and shadcn parts as the app, prerendered to build-site/.
// `bun run build:site` also copies the demo build into build-site/nyx/.
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: { runes: true },
			adapter: adapter({ pages: 'build-site-pages', assets: 'build-site-pages' }),
			alias: { $lib: 'src/lib' },
			outDir: '.svelte-kit-site',
			// /nyx/ is the demo, copied in after this build, so the crawler cannot find it.
			prerender: {
				handleHttpError: ({ path, message }) => {
					if (!path.startsWith('/nyx/')) throw new Error(message);
				}
			},
			files: { routes: 'site/routes', appTemplate: 'site/app.html', assets: 'site/static' }
		})
	]
});
