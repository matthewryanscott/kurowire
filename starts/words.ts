// What a text begins with, as running words: for a card that is seen from afar. Pure.

import { plainWords, shortened } from "../words.ts";

/** So many letters fill a large card from afar, and so much of a text is read for them. */
const MOST = { words: 700, read: 6000 };
/** The title at the top of a text: a card has the note's name there. */
const TITLE = /^\s*#\s[^\n]*\n(?=[\s\S]*\S)/u;
const ENTRY = /^\s*(?:[-*+]|\d+[.)])\s+(?:\[(?<done>[ x])\]\s+)?/iu;
/** Where a list ends and something else follows it. */
const AFTER_LIST = /(?<entry>^[ \t]*(?:[-*+]|\d+[.)])[ \t].*)\n[ \t]*\n(?=\w)(?!\d+[.)]\s)/gmu;
const TABLE = /^\s*\|(?<cells>.*)\|\s*$/u;
/** The line below a table's head: that says nothing. */
const BELOW = /^[-:|\s]+$/u;
/** It stays with the word before it: no line begins with a dot. */
const APART = "\u00A0· ";
/** Dots that came together, or stand at either end. */
const DOTS = /(?:\s*·)+(?:\s+|$)/gu;
const ENDS = /^\s*·\s*|\s*·\s*$/gu;
/** What a task has before it: that stays with its first word. */
const BOX = /(?<box>[☐✓]) /gu;

/** What a task has before it, done or open; nothing for what is none. */
function boxOf(done: string | undefined): string {
	if (done === undefined) {
		return "";
	}
	return done.trim() === "" ? "☐ " : "✓ ";
}
/** One line of it: an entry of a list stands apart from the one before it, and says whether it is done; so does each cell of a table. */
function told(line: string): string {
	const [, cells] = TABLE.exec(line) ?? [];
	if (cells !== undefined) {
		return BELOW.test(cells) ? "" : APART + cells.split("|").join(APART);
	}
	const [sign, done] = ENTRY.exec(line) ?? [];
	return sign === undefined ? line : `${APART}${boxOf(done)}${line.slice(sign.length)}`;
}

/** `most`: how many letters of it. */
export function startOf(markdown: string, most: number = MOST.words): string {
	const text = markdown.slice(0, MOST.read).replace(TITLE, "");
	const words = plainWords(text.replaceAll(AFTER_LIST, `$<entry>\n${APART}`).split("\n").map(told).join("\n"));
	return shortened(words.replaceAll(DOTS, APART).replaceAll(ENDS, "").replaceAll(BOX, "$<box>\u00A0"), most);
}
