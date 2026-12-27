// Neon in all of Pi before a page's first paint: a script in its head, before any stylesheet of Kurowire's is there. The
// colours are those the page kept of `neon.module.css` when it had them last (`look.ts`): there is no other list of them.

import { keyOf } from "./kept-key.ts";

/** What this device keeps: whether neon is on, whether in all of Pi, and the rules for that. */
export const KEYS = { neon: keyOf("neon"), all: keyOf("neon-all"), rules: keyOf("neon-rules") } as const;
/** What the page's root says: that neon is on, and that all of Pi wears it. */
export const NEON = "data-kurowire-neon";
export const ALL = "data-kurowire-neon-all";
/** Where Pi says that it is light or dark. */
export const DARK = "data-color-scheme";

export const NEON_HEAD_SCRIPT = `(() => {
	try {
		const kept = (key) => localStorage.getItem(key);
		const rules = kept(${JSON.stringify(KEYS.rules)});
		if (kept(${JSON.stringify(KEYS.neon)}) !== "on" || kept(${JSON.stringify(KEYS.all)}) !== "on" || !rules) return;
		const sheet = new CSSStyleSheet();
		sheet.replaceSync(rules);
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
		const root = document.documentElement;
		root.setAttribute(${JSON.stringify(NEON)}, "");
		root.setAttribute(${JSON.stringify(ALL)}, "");
		root.setAttribute(${JSON.stringify(DARK)}, "dark");
	} catch {
		// A closed storage or an old browser: the page wears it once Kurowire is loaded.
	}
})();`;
