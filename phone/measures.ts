// What the measures of a card go by on a phone, beside how large it is: how large the letters are for who looks, and how round the
// theme's corners. Both are looked up as the view rests, once for all cards. Somebody who has larger letters needs more room for the
// same words, so there a card says less from afar.

import { levelOn } from "../stores/levels.ts";
import type { Levels } from "../stores/sight.ts";

/** How large letters usually are, and how round a card is where the theme says nothing, in pixels. */
const USUAL = { letters: 16, corner: 14 };

interface Measures {
	/** How much larger than usual the letters are. */
	readonly letters: number;
	/** The theme's own corner of a card, in pixels. */
	readonly corner: number;
}
let now: Measures = { letters: 1, corner: USUAL.corner };
/** As they were looked up last. */
export const measures = (): Measures => now;

/** Looks them up, for what is in `element`. */
export function measure(element: Element): Measures {
	const px = (value: string): number => Number.parseFloat(value);
	const letters = px(getComputedStyle(document.documentElement).fontSize) / USUAL.letters || 1;
	const corner = px(getComputedStyle(element).getPropertyValue("--kurowire-round-card"));
	now = { letters, corner: Number.isNaN(corner) ? USUAL.corner : corner };
	return now;
}

/** What there is room for on a card. */
export const onPhone: Levels = (size, zoom, was) => levelOn(size, { zoom, letters: now.letters, was });
