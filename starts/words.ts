// What a note begins with, as running words: for a card that is seen from afar. Pure.

import { plainWords, shortened } from "../words.ts";

/** So many letters fill the largest card from afar, and so much of a text is read for them. */
const MOST = { words: 320, read: 4000 };
/** The title at the top of a text: a card has the note's name there. */
const TITLE = /^\s*#\s[^\n]*\n(?=[\s\S]*\S)/u;
const ENTRY = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[(?<done>[ x])\]\s+)?/iu;
const TABLE = /^\s*\|(?<cells>.*)\|\s*$/u;
/** The line below a table's head: that says nothing. */
const BELOW = /^[-:|\s]+$/u;
const APART = " · ";
/** Dots that came together, or stand at either end. */
const DOTS = /(?:\s*·)+(?:\s+|$)/gu;
const ENDS = /^\s*·\s*|\s*·\s*$/gu;

/** One line of it: an entry of a list stands apart from the one before it, and says whether it is done; so does each cell of a table. */
function told(line: string): string {
	const [, cells] = TABLE.exec(line) ?? [];
	if (cells !== undefined) {
		return BELOW.test(cells) ? "" : APART + cells.split("|").join(APART);
	}
	const [sign, done] = ENTRY.exec(line) ?? [];
	return sign === undefined ? line : `${APART}${done?.trim() ? "✓ " : ""}${line.slice(sign.length)}`;
}

export function startOf(markdown: string): string {
	const text = markdown.slice(0, MOST.read).replace(TITLE, "");
	const words = plainWords(text.split("\n").map(told).join("\n"));
	return shortened(words.replaceAll(DOTS, APART).replaceAll(ENDS, ""), MOST.words);
}
