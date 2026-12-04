import { asset } from '$app/paths';

// Hairline figures (static/hairline/, MIT, engine unchanged from @lucasmarkes/hairline) are classic
// scripts: kernel.js defines the global `HL`, and a figure file announces itself by calling
// `hairline(spec)` while it runs. They load only when a page shows one.

export type Figure = { set(value: number): void; destroy(): void; online?(on: boolean): void };
type Stop = [number, number] | null;
type Spec = {
	range: [number, number, number];
	tour: Stop[] | null;
	mount(
		ctx: { stage: HTMLElement; svg: SVGElement; read: { textContent: string } },
		value: number
	): Figure;
};

declare global {
	interface Window {
		HL: {
			inject(root: Document): void;
			mk(tag: string, attrs: Record<string, unknown>, parent: Element): SVGElement;
			tour(stage: HTMLElement, stops: Stop[], onStop: (i: number) => void): { stop(): void };
		};
		hairline?: (spec: Spec) => void;
	}
}

const script = (src: string) =>
	new Promise<void>((resolve, reject) => {
		const el = document.createElement('script');
		el.src = src;
		el.onload = () => resolve();
		el.onerror = () => reject(new Error(`${src} failed to load`));
		document.head.append(el);
	});

let kernel: Promise<void> | undefined;
// Figures report through one global, so they load one at a time.
let queue: Promise<unknown> = Promise.resolve();
const specs = new Map<string, Promise<Spec>>();

function spec(name: string): Promise<Spec> {
	let s = specs.get(name);
	if (!s) {
		s = queue.then(async () => {
			kernel ??= script(asset('hairline/kernel.js'));
			await kernel;
			let got: Spec | undefined;
			window.hairline = (x) => {
				got = x;
			};
			await script(asset(`hairline/${name}.js` as 'hairline/router.js'));
			if (!got) throw new Error(`Figure "${name}" did not call hairline().`);
			return got;
		});
		queue = s.catch(() => {});
		specs.set(name, s);
	}
	return s;
}

/**
 * Draws figure `name` into `host`. With `lap`, its tour walks it once, for hands that can't hover;
 * the engine skips that under reduced motion and gives way to a tap.
 */
export async function mountFigure(name: string, host: HTMLElement, lap: boolean) {
	const s = await spec(name);
	window.HL.inject(document);
	host.dataset.hairline = name;
	const svg = window.HL.mk('svg', { viewBox: '0 0 400 320', 'aria-hidden': 'true' }, host);
	const figure = s.mount({ stage: host, svg, read: { textContent: '' } }, s.range[1]);
	const stops = s.tour;
	const tour =
		lap && stops
			? window.HL.tour(host, stops, (i) => stops[i] === null && tour?.stop())
			: undefined;
	return {
		figure,
		destroy() {
			tour?.stop();
			figure.destroy();
			host.replaceChildren();
		}
	};
}
