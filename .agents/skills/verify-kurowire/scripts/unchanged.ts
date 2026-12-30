// What a theme can't reach, said by the page itself: what looks the same in two themes that have nothing in common.

import type { Hands } from "../../../../test/hands.ts";
import { wears } from "../../../../test/wearing.ts";
import type { Theme } from "../../../../themes/theme.ts";

/** What of ours looks the same in `one` and in `other`, as "part: what of it, how". The page wears `one` before and after. */
export async function keeps(h: Hands, one: Theme, other: Theme): Promise<readonly string[]> {
	await h.js(`(() => {
		const OURS = /(?:^| )chord_[0-9a-f]+_([\\w-]+)/u;
		const own = (element) => OURS.exec(element?.getAttribute("class") ?? "")?.[1];
		/** By its own name, or as what it is in the next one around it that has one. */
		const nameOf = (element) => own(element) ?? (own(element.parentElement) ?? "") + " > " + element.localName;
		// A piece of each theme to choose from is in its own.
		const inside = [...document.querySelectorAll("[data-kurowire-look], [data-kurowire-look] *:not([data-kurowire-theme-choice] *)")];
		window.looked = inside.filter((each) => each.checkVisibility() && getComputedStyle(each).clipPath !== "inset(50%)");
		window.looks = () => window.looked.map((each) => {
			const style = getComputedStyle(each);
			const says = [...each.childNodes].some((node) => node.nodeType === 3 && node.data.trim() !== "");
			const lined = style.borderTopWidth !== "0px" && style.borderTopStyle !== "none";
			return {
				of: nameOf(each),
				letters: says ? style.color : "",
				ground: style.backgroundColor === "rgba(0, 0, 0, 0)" ? "" : style.backgroundColor,
				picture: style.backgroundImage === "none" ? "" : style.backgroundImage,
				line: lined && style.borderTopColor !== "rgba(0, 0, 0, 0)" ? style.borderTopColor : "",
				shadow: style.boxShadow === "none" ? "" : style.boxShadow,
				corner: /^(?:[0-2]px|50%|\\d{3,}px)$/u.test(style.borderTopLeftRadius) ? "" : style.borderTopLeftRadius,
				spacing: says ? style.letterSpacing : "",
			};
		});
		window.first = window.looks();
		const soft = new CSSStyleSheet();
		soft.replaceSync("*, *::before, *::after { transition: none !important; }");
		window.soft = soft;
		document.adoptedStyleSheets = [...document.adoptedStyleSheets, soft];
	})()`);
	await h.js(wears(other, true));
	const same = await h.js<string[]>(`(() => {
		const now = window.looks();
		const same = window.first.flatMap((was, at) =>
			Object.keys(was).filter((what) => what !== "of" && was[what] !== "" && was[what] === now[at][what]).map((what) => was.of + ": " + what + " " + was[what].slice(0, 90)));
		document.adoptedStyleSheets = document.adoptedStyleSheets.filter((each) => each !== window.soft);
		return [...new Set(same)];
	})()`);
	await h.js(wears(one, true));
	return same;
}
