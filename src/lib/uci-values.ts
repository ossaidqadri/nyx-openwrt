// Pure uci helpers, kept apart from uci.ts so they load without the ubus session (tests, checks).
export type Section = { name: string; type: string; v: Record<string, string | string[]> };

/** uci options are a string or a list; always get a list. */
export const list = (x: string | string[] | undefined): string[] =>
	Array.isArray(x) ? x : x ? [x] : [];

export const ofType = (sections: Section[], type: string) =>
	sections.filter((s) => s.type === type);

/** One staged uci change. `add` with a `section` gives the new section that name. */
export type UciOp =
	| { op: 'set'; config: string; section: string; values: Record<string, string | string[]> }
	| { op: 'unset'; config: string; section: string; option: string }
	| {
			op: 'add';
			config: string;
			type: string;
			values: Record<string, string | string[]>;
			section?: string;
	  }
	| { op: 'delete'; config: string; section: string };

/** uci booleans are written as 1/0, on/off, true/false, yes/no. */
export const isOn = (x: string | string[] | undefined, dflt = false) => {
	const v = list(x)[0]?.toLowerCase();
	return v === undefined ? dflt : ['1', 'on', 'true', 'yes', 'enabled'].includes(v);
};
