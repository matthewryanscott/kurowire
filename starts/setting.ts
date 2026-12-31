// How what a text begins with is set on a card that is seen from afar, in parts of how large its letters are
// (`beginning.module.css` has the same numbers): how high a line is and how far apart its blocks are. Pure.

import { widthsOf, wrapped } from "../stores/letters.ts";
import { LINE } from "../stores/levels.ts";
import type { Block, Kind } from "./blocks.ts";

/** What is clear above a block that follows another one. */
const GAPS = { heading: 0.95, below: 0.2, text: 0.62, entry: 0.25 };
/** Reckoned with letters narrower than they are in any theme: rather one block too many than a card that ends before its text. */
const NARROW = 0.78;

const isEntry = (kind: Kind | undefined): boolean => kind === "entry" || kind === "open" || kind === "done";
/** What is clear between a block and the one `before` it. */
export function gapAbove(kind: Kind, before: Kind | undefined): number {
	if (before === undefined) {
		return 0;
	}
	if (kind === "heading") {
		return GAPS.heading;
	}
	if (before === "heading") {
		return GAPS.below;
	}
	return isEntry(kind) && isEntry(before) ? GAPS.entry : GAPS.text;
}

/** How many of `blocks` a card so `wide` and so `high` needs to be full: the others aren't drawn. */
export function fillingOf(
	blocks: readonly Block[],
	{ wide, high }: { readonly wide: number; readonly high: number },
): number {
	let at = 0;
	const last = blocks.findIndex(({ kind, words }, n) => {
		at += gapAbove(kind, blocks[n - 1]?.kind) + LINE * wrapped(widthsOf(words), wide / NARROW);
		return at > high;
	});
	return last < 0 ? blocks.length : last + 1;
}
