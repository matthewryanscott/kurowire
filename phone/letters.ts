// How large the letters are on a phone. Somebody who has them larger needs more room for the same words, so there a card says
// less from afar.

import type { levelAt } from "../stores/sight.ts";
import { levelOn } from "./sizes.ts";

/** How large they usually are, in pixels. */
const USUAL = 16;
let now = 1;

/** How much larger than usual the letters are, as it was looked last. */
export const letters = (): number => now;

/** What there is room for on a card, with letters as large as they are now. */
export function levelsOnPhone(): typeof levelAt {
	now = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / USUAL || 1;
	return (box, zoom) => levelOn(box, zoom, now);
}
