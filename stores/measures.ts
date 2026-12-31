// What the measures of a card go by, beside how large it is on the screen: how large the letters are for who looks, and how round
// the theme's corners. Both are looked up as the view rests, once for all cards.

import { sure } from "../sure.ts";

/** How large letters usually are, and how round a card and a cell are where the theme says nothing, in pixels. */
const USUAL = { letters: 16, card: 14, cell: 22 };

interface Measures {
	/** How much larger than usual the letters are. */
	readonly letters: number;
	/** The theme's own corners, in pixels. */
	readonly corners: { readonly card: number; readonly cell: number };
}
let now: Measures = { letters: 1, corners: { card: USUAL.card, cell: USUAL.cell } };
/** As they were looked up last. */
export const measures = (): Measures => now;

/** Looks them up, for what is in `element`. */
export function measure(element: Element | null): Measures {
	const style = getComputedStyle(sure(element));
	const corner = (of: "card" | "cell"): number => {
		const said = Number.parseFloat(style.getPropertyValue(`--kurowire-round-${of}`));
		return Number.isNaN(said) ? USUAL[of] : said;
	};
	const letters = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / USUAL.letters || 1;
	const corners = { card: corner("card"), cell: corner("cell") };
	// The same one as long as nothing changed: who goes by it knows it again.
	if (letters !== now.letters || corners.card !== now.corners.card || corners.cell !== now.corners.cell) {
		now = { letters, corners };
	}
	return now;
}
