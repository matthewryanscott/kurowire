// How large a note is to be for what is written in it, without a page to measure it on: worked out from its Markdown, by
// what Pi's documents take on a note's card. Close is enough: a note scrolls. Pure.

import { UNIT } from "../geometry.ts";
import { sure } from "../sure.ts";
import { NOTE, type Size } from "./spots.ts";

/** How wide a note gets, step by step, as its text gets longer; and how wide at most, for a table or for code. */
const WIDE = { some: 440, more: 560, most: 640 };
const WIDTHS = [NOTE.w, WIDE.some, WIDE.more];
/** From which height on it rather gets wider, if that makes it so much lower at least. */
const TALL = { from: 520, saves: 60 };
/** The most it has: from there on it scrolls. */
const HEIGHT = { least: 220, most: 640 };

/** What the card takes around its text: beside it, and its head with the space above and below the text. */
const AROUND = { w: 26, h: 80 };
const LINE = 24;
/** Room above what comes after something else. */
const ABOVE = { text: 16, next: 8, quote: 32, code: 24, rule: 48 };
/** A heading by its level: its line, how much wider its letters are than those of the text, and the room above it. */
const HEADINGS = [
	{ line: 48, wide: 2.3, above: 16 },
	{ line: 40, wide: 2.05, above: 48 },
	{ line: 36, wide: 1.8, above: 32 },
	{ line: 32, wide: 1.55, above: 24 },
	{ line: 28, wide: 1.35, above: 24 },
	{ line: 24, wide: 1.15, above: 24 },
] as const;
/** How far in an entry of a list and what is quoted stand. */
const INDENT = 24;
const CODE = { letter: 9.4, beside: 32, around: 16 };
/** A table's cell is at most so wide, and its text goes on in the next line. */
const CELL = { most: 170, apart: 24, around: 17 };

/** How wide a letter is: one of Chinese, Japanese or Korean is as wide as it is high. */
const LETTER = 7.7;
const FULL_LETTER = 16;
const FULL = /[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uff60]/u;
const wideOf = (text: string): number =>
	Array.from(text).reduce((sum, letter) => sum + (FULL.test(letter) ? FULL_LETTER : LETTER), 0);

interface Heading {
	readonly kind: "heading";
	readonly text: string;
	readonly as: (typeof HEADINGS)[number];
}
/** What a table has, row by row. */
interface Table {
	readonly kind: "table";
	readonly rows: (readonly string[])[];
}
/** Words that go on in the next line of the source. */
interface Words {
	readonly kind: "text" | "item" | "quote";
	text: string;
	readonly indent: number;
}
interface Code {
	readonly kind: "code";
	readonly lines: string[];
}
type Block = Heading | Table | Words | Code | { readonly kind: "rule" };

const FENCE = /^\s*(?<fence>`{3,}|~{3,})/u;
const HEADING = /^ {0,3}(?<marks>#{1,6})\s+(?<text>.*)$/u;
const RULED = /^ {0,3}(?:(?:- *){3,}|(?:\* *){3,}|(?:_ *){3,})$/u;
const ROW = /^\s*\|(?<cells>.*?)\|?\s*$/u;
/** The row that only says that there is a table. */
const DASHES = /^[\s|:-]+$/u;
const ITEM = /^(?<before>\s*)(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?(?<text>.*)$/u;
const QUOTED = /^\s*>\s?/u;
/** A list in a list is written so many letters further in, at least. */
const NESTED = 2;
const SPACES = /\s+/u;

/** What of a line is read: a link by its words, and none of the marks. */
const read = (text: string): string =>
	text.replace(/!?\[(?<words>[^\]]*)\]\([^)]*\)/gu, "$<words>").replace(/[*`]/gu, "");

const headingOf = (line: string): Heading | undefined => {
	const { marks = "", text = "" } = HEADING.exec(line)?.groups ?? {};
	const as = HEADINGS[marks.length - 1];
	return as === undefined ? undefined : { kind: "heading", text: read(text), as };
};

const itemOf = (line: string): Words | undefined => {
	const found = ITEM.exec(line)?.groups;
	if (found === undefined) {
		return undefined;
	}
	const { before = "", text = "" } = found;
	const depth = Math.floor(before.replaceAll("\t", "    ").length / NESTED);
	return { kind: "item", text: read(text), indent: INDENT * (depth + 1) };
};

/** What a line that is no code begins; `undefined`: it goes on with `open`, the block before it. */
function blockOf(line: string, open: Block | undefined): Block | undefined {
	const row = ROW.exec(line)?.groups?.cells;
	if (row !== undefined) {
		const table: Table = open?.kind === "table" ? open : { kind: "table", rows: [] };
		if (!DASHES.test(line)) {
			table.rows.push(row.split("|").map((cell) => read(cell.trim())));
		}
		return table === open ? undefined : table;
	}
	const begun = headingOf(line) ?? (RULED.test(line) ? ({ kind: "rule" } as const) : itemOf(line));
	if (begun !== undefined) {
		return begun;
	}
	const text = read(line.replace(QUOTED, "").trim());
	if (open?.kind === "text" || open?.kind === "item" || open?.kind === "quote") {
		open.text += ` ${text}`;
		return undefined;
	}
	return QUOTED.test(line) ? { kind: "quote", text, indent: INDENT } : { kind: "text", text, indent: 0 };
}

function blocksOf(markdown: string): readonly Block[] {
	const blocks: Block[] = [];
	let code: { readonly fence: string; readonly lines: string[] } | undefined;
	/** The block a line may go on with: none after an empty line. */
	let open: Block | undefined;
	for (const line of markdown.split("\n")) {
		const fence = FENCE.exec(line)?.groups?.fence;
		if (code !== undefined) {
			if (fence?.startsWith(code.fence) === true) {
				code = undefined;
			} else {
				code.lines.push(line);
			}
		} else if (fence !== undefined) {
			code = { fence, lines: [] };
			blocks.push({ kind: "code", lines: code.lines });
			open = undefined;
		} else if (line.trim() === "") {
			open = undefined;
		} else {
			const next = blockOf(line, open);
			if (next !== undefined) {
				blocks.push(next);
				open = next;
			}
		}
	}
	return blocks;
}

/** How many lines `text` takes in `width`, its letters `wide` times as wide as usual. */
function linesOf(text: string, width: number, wide = 1): number {
	let [lines, along] = [1, 0];
	for (const word of text.split(SPACES)) {
		const long = wideOf(word) * wide;
		if (along > 0 && along + long > width) {
			lines += 1;
			along = 0;
		}
		// One longer than the line is broken.
		lines += Math.max(0, Math.ceil(long / width) - 1);
		along += (long % width) + LETTER * wide;
	}
	return lines;
}

const cellWide = (text: string) => Math.min(CELL.most, wideOf(text));

/** How high `block` is where the text is `width` wide. */
function heightOf(block: Block, width: number): number {
	switch (block.kind) {
		case "heading":
			return linesOf(block.text, width, block.as.wide) * block.as.line;
		case "code":
			return block.lines.length * LINE + CODE.around;
		case "table":
			return block.rows.reduce(
				(sum, row) => sum + Math.max(...row.map((cell) => linesOf(cell, CELL.most))) * LINE + CELL.around,
				0,
			);
		case "rule":
			return 1;
		default:
			return linesOf(block.text, width - block.indent) * LINE;
	}
}

/** The room above `block`, after `before`. */
function above(block: Block, before: Block | undefined): number {
	if (before === undefined) {
		return 0;
	}
	switch (block.kind) {
		case "heading":
			return block.as.above;
		case "item":
			return before.kind === "item" ? ABOVE.next : ABOVE.text;
		case "table":
			return ABOVE.text;
		default:
			return ABOVE[block.kind];
	}
}

/** How wide `block` wants the text to be: a table and code don't go on in the next line. */
function wants(block: Block): number {
	if (block.kind === "code") {
		return Math.max(0, ...block.lines.map((line) => line.length * CODE.letter + CODE.beside));
	}
	if (block.kind === "table") {
		const columns = Math.max(0, ...block.rows.map((row) => row.length));
		const wide = Array.from({ length: columns }, (_, at) =>
			Math.max(...block.rows.map((row) => cellWide(row[at] ?? ""))),
		);
		return wide.reduce((sum, each) => sum + each + CELL.apart, 0);
	}
	return 0;
}

const upToUnit = (value: number) => Math.ceil(value / UNIT) * UNIT;

/** How high a note is for `blocks` where it is `w` wide. */
const highFor = (blocks: readonly Block[], w: number): number =>
	upToUnit(
		blocks.reduce((sum, block, at) => sum + above(block, blocks[at - 1]) + heightOf(block, w - AROUND.w), AROUND.h),
	);

/** The size of a note that says `markdown`; `w`: as wide as somebody wants it. */
export function noteSize(markdown: string, w?: number): Size {
	const blocks = blocksOf(markdown);
	// Nothing in it but its title: room to write.
	const least = blocks.every(({ kind }) => kind === "heading") ? NOTE.h : HEIGHT.least;
	const wanted = Math.min(WIDE.most, upToUnit(Math.max(0, ...blocks.map(wants)) + AROUND.w));
	const widths = w === undefined ? WIDTHS.map((each) => Math.max(each, wanted)) : [w];
	const heights = widths.map((each) => highFor(blocks, each));
	const enough = Math.max(TALL.from, Math.min(...heights) + TALL.saves);
	const at = heights.findIndex((height) => height <= enough);
	return { w: sure(widths[at]), h: Math.min(HEIGHT.most, Math.max(least, sure(heights[at]))) };
}
