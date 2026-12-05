// Fails when the router build grows past the budget: gzip total of build/*.{js,css,html}.
// Run after `bun run build`. Raise BUDGET deliberately (and say why in the commit) when a feature earns it.

import { gzipSync } from 'node:zlib';
import { Glob } from 'bun';

const BUDGET = Number(process.env.NYX_BUDGET ?? 540_000);
let total = 0;
for (const f of new Glob('**/*.{js,css,html}').scanSync('build')) {
	total += gzipSync(await Bun.file(`build/${f}`).bytes()).length;
}
const pct = Math.round((total / BUDGET) * 100);
console.log(`router build: ${total} bytes gzip, budget ${BUDGET} (${pct}%)`);
if (total > BUDGET) {
	console.error(`over budget by ${total - BUDGET} bytes`);
	process.exit(1);
}
