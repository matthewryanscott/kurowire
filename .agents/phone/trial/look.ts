// What the trial wears: Pi's own look, or one of Kurowire's themes, from their own files.

import { THEMES } from "../../../themes/list.ts";
import { ALL, sheetOf, THEME } from "../../../themes/sheet.ts";

export interface Look {
	readonly theme: string | undefined;
	readonly light: "phone" | "light" | "dark";
	/** How large all letters are, in percent. */
	readonly letters: number;
}
const asked = new URLSearchParams(location.search);
const KEY = "phone.look";
/** As it was left. `null` is Pi's own look, which a JSON can't leave out. */
const kept = (): Partial<Look> => {
	try {
		const { theme, ...more } = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look> & {
			theme?: string | null;
		};
		return { ...more, ...(theme === undefined ? {} : { theme: theme ?? undefined }) };
	} catch {
		return {};
	}
};
export const firstLook = (): Look => {
	const theme = asked.get("theme");
	return {
		theme: "neon",
		light: "phone",
		letters: 100,
		...kept(),
		...(theme === null ? {} : { theme: theme === "pi" ? undefined : theme }),
		...(asked.has("light") ? { light: asked.get("light") as Look["light"] } : {}),
		...(asked.has("letters") ? { letters: Number(asked.get("letters")) } : {}),
	};
};

const sheet = new CSSStyleSheet();
export function wear({ theme, light, letters }: Look): void {
	localStorage.setItem(KEY, JSON.stringify({ theme: theme ?? null, light, letters }));
	const root = document.documentElement;
	const worn = THEMES.find(({ id }) => id === theme);
	sheet.replaceSync(worn === undefined ? "" : sheetOf(worn));
	if (!document.adoptedStyleSheets.includes(sheet)) {
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
	}
	root.toggleAttribute(THEME, worn !== undefined);
	root.toggleAttribute(ALL, worn !== undefined);
	if (light === "phone") {
		root.removeAttribute("data-color-scheme");
	} else {
		root.setAttribute("data-color-scheme", light);
	}
	root.style.fontSize = letters === 100 ? "" : `${letters}%`;
	requestAnimationFrame(() => {
		const ground = getComputedStyle(document.body).backgroundColor;
		document.querySelector('meta[name="theme-color"]')?.setAttribute("content", ground);
	});
}
