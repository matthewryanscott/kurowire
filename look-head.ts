// The theme one chose, before a page's first paint: a script in its head, before anything of Kurowire's is there. It puts
// on what the page kept of the theme when it wore it last (`look.ts`): there is no other list of the colours.

import { keyOf } from "./kept-key.ts";
import { ALL, THEME } from "./themes/sheet.ts";

/** What this device keeps. */
export const KEYS = {
	/** The id of the theme that is on; "": Pi's own look. */
	theme: keyOf("theme"),
	/** The id of the one that was on last. */
	last: keyOf("theme-last"),
	/** Whether all of Pi wears it. */
	all: keyOf("theme-all"),
	/** The one that is on as a page wears it: a `Worn`. */
	worn: keyOf("theme-worn"),
} as const;
export interface Worn {
	readonly id: string;
	readonly scheme: "dark" | "light";
	readonly sheet: string;
}

/** Up to 0.14 there was one theme and a switch for it. What it kept is read until `look.ts` has written it anew. */
export const FORMER = {
	id: "neon",
	on: keyOf("neon"),
	all: keyOf("neon-all"),
	rules: keyOf("neon-rules"),
	mark: "data-kurowire-neon",
} as const;

/** Where Pi says that it is light or dark. */
export const DARK = "data-color-scheme";

const words = JSON.stringify;
export const LOOK_HEAD_SCRIPT = `(() => {
	try {
		const kept = (key) => localStorage.getItem(key);
		let worn = JSON.parse(kept(${words(KEYS.worn)}));
		let all = kept(${words(KEYS.all)}) === "on";
		if (kept(${words(KEYS.theme)}) === null && kept(${words(FORMER.on)}) === "on" && kept(${words(FORMER.rules)})) {
			const sheet = kept(${words(FORMER.rules)}).replaceAll(${words(FORMER.mark)}, ${words(THEME)});
			worn = { id: ${words(FORMER.id)}, scheme: "dark", sheet };
			all = kept(${words(FORMER.all)}) === "on";
		}
		if (!worn) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(worn.sheet);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		const root = document.documentElement;
		root.setAttribute(${words(THEME)}, worn.id);
		if (!all) return;
		root.setAttribute(${words(ALL)}, "");
		root.setAttribute(${words(DARK)}, worn.scheme);
	} catch {
		// A closed storage or an old browser: the page wears it once Kurowire is loaded.
	}
})();`;
