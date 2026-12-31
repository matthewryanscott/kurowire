// What a text begins with, in its own Markdown and no more of it than a card seen from afar has room for. Pure.

import { shortened } from "../words.ts";

/** So much of a text is told, and so much of it is read for that: what isn't shown from afar may stand before it. */
const MOST = { told: 2400, read: 24_000 };
/** What isn't shown from afar: code, tables, pictures, what is hidden in the text, and what a tool wrote at its head. */
const LEFT_OUT = [
	/^---\n[\s\S]*?\n---\n/u,
	/^[ \t]*(?<fence>`{3,}|~{3,})[\s\S]*?(?:^[ \t]*\k<fence>[`~]*[ \t]*$|$(?![\s\S]))/gmu,
	/<!--[\s\S]*?(?:-->|$)/gu,
	/^[ \t]*\|.*\|[ \t]*$/gmu,
	/!\[[^\]\n]*\]\([^)\n]*\)/gu,
];
const GAPS = /\n{3,}/gu;

/** Told of a text that has something in it, but nothing to read from afar: a table alone, a picture. */
export const NO_WORDS = "\n";
/** `most`: how many letters of it. `""`: there is nothing in it. */
export function startOf(markdown: string, most: number = MOST.told): string {
	const text = LEFT_OUT.reduce((all, one) => all.replace(one, "\n"), markdown.slice(0, MOST.read))
		.replaceAll(GAPS, "\n\n")
		.trim();
	if (text === "" && markdown.trim() !== "") {
		return NO_WORDS;
	}
	if (text.length <= most) {
		return text;
	}
	// It ends with a whole line, or where the last one is very long with a whole word.
	const end = text.lastIndexOf("\n", most);
	return end > most / 2 ? text.slice(0, end) : shortened(text, most);
}
