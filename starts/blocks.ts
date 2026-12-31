// What a text begins with, in its own blocks: a heading, a paragraph, an entry of a list. Pi's parser reads it, and nothing more of
// it is kept than a card seen from afar shows. Pure.

import {
	type BlockNode,
	githubTags,
	type InlineNode,
	type ListNode,
	parse,
} from "@earendil-works/elanor-markdown/core";

/** Some words of a block. `strong`: they stand out in it; `first`: they are the first sentence of the text, which says what it is about. */
export interface Piece {
	readonly words: string;
	readonly how: "plain" | "strong" | "first";
}
/** `open` and `done`: a task. */
export type Kind = "heading" | "text" | "entry" | "open" | "done" | "quote";
export interface Block {
	readonly kind: Kind;
	/** The number of an entry whose list counts. */
	readonly number?: number;
	/** How deep in other lists an entry is. */
	readonly depth: number;
	readonly pieces: readonly Piece[];
	readonly words: string;
}

/** More has no room on any card from afar. */
const MOST = 14;
/** Deeper lists aren't told apart from there. */
const DEEPEST = 2;
const GAP = /\s+/gu;
/** So many letters that stand out at most. */
const STRONG = 40;

function piecesOf(nodes: readonly InlineNode[], how: Piece["how"] = "plain"): readonly Piece[] {
	return nodes.flatMap((node): readonly Piece[] => {
		switch (node.type) {
			case "text":
				return [{ words: node.value, how }];
			case "inlineCode":
				return [{ words: node.code, how }];
			case "math":
				return [{ words: node.tex, how }];
			case "mention":
				return [{ words: `@${node.name}`, how }];
			case "fileReference":
				return [{ words: node.path, how }];
			case "break":
				return [{ words: " ", how }];
			case "image":
				return [];
			case "strong": {
				const strong = piecesOf(node.children, "strong");
				// So much of it that it stands out from nothing any more.
				return wordsOf(strong).length > STRONG ? piecesOf(node.children, how) : strong;
			}
			default:
				return piecesOf(node.children, how);
		}
	});
}
const wordsOf = (pieces: readonly Piece[]): string => pieces.map(({ words }) => words).join("");
/** A block of `nodes`; none where there is nothing to read in it. */
function blockOf(kind: Kind, nodes: readonly InlineNode[], more: Partial<Block> = {}): readonly Block[] {
	const pieces = piecesOf(nodes)
		.map((piece) => ({ ...piece, words: piece.words.replaceAll(GAP, " ") }))
		.filter((piece) => piece.words !== "");
	const words = wordsOf(pieces).trim();
	return words === "" ? [] : [{ kind, depth: 0, pieces, words, ...more }];
}
function entriesOf(list: ListNode, depth: number): readonly Block[] {
	return list.children.flatMap(({ task, children }, n) => {
		const [first] = children;
		const kind = task === null ? "entry" : (task.checked && "done") || "open";
		const number = list.ordered && task === null ? { number: list.start + n } : {};
		const own = first?.type === "paragraph" ? blockOf(kind, first.children, { depth, ...number }) : [];
		const inner = children.flatMap((child) =>
			child.type === "list" ? entriesOf(child, Math.min(DEEPEST, depth + 1)) : [],
		);
		return [...own, ...inner];
	});
}
/** Code, tables, pictures and lines across are left out. */
const blocksIn = (nodes: readonly BlockNode[], kind: "text" | "quote" = "text"): readonly Block[] =>
	nodes.flatMap((node): readonly Block[] => {
		switch (node.type) {
			case "heading":
				return blockOf("heading", node.children);
			case "paragraph":
				return blockOf(kind, node.children);
			case "blockquote":
				return blocksIn(node.children, "quote");
			case "list":
				return entriesOf(node, 0);
			default:
				return [];
		}
	});

const NOT_WORDS = /[^\p{L}\p{N}]+/gu;
const plain = (words: string): string => words.replaceAll(NOT_WORDS, " ").trim().toLowerCase();
/** Whether `heading` says no more than the name its card has already, or less. */
function isNamed(heading: string, name: string): boolean {
	const [said, known] = [plain(heading), plain(name)];
	return said !== "" && (known.startsWith(said) || said.startsWith(known)) && known !== "";
}

/** Fewer letters say nothing alone, as a date does: the next sentence belongs to them. A longer one than that has a beginning, too. */
const FIRST = { least: 30, most: 180 };
const SENTENCE = /[.!?…]["”’)]*(?=\s|$)/gu;
/** Of a long one: as far as it takes a breath, or else some words of it. */
const BREATH = /^.{40,119}[,;:](?=\s)/u;
const WORDS = /^.{0,89}(?=\s)/u;
/** How many letters of `words` say what a text is about. */
function firstIn(words: string): number {
	const end = [...words.matchAll(SENTENCE)].find((each) => each.index + each[0].length >= FIRST.least);
	// A short one that ends without any is a sentence, too.
	const first = end === undefined ? words.length : end.index + end[0].length;
	return first <= FIRST.most ? first : (BREATH.exec(words) ?? WORDS.exec(words) ?? [words])[0].length;
}
/** `block`, the first paragraph of a text, with its first sentence told apart from the others. */
function withFirst(block: Block): Block {
	const first = firstIn(block.words);
	let at = 0;
	const pieces = block.pieces.flatMap(({ words, how }): readonly Piece[] => {
		const from = at;
		at += words.length;
		const [before, after] = [words.slice(0, Math.max(0, first - from)), words.slice(Math.max(0, first - from))];
		return [
			...(before === "" ? [] : [{ words: before, how: "first" } as const]),
			...(after === "" ? [] : [{ words: after, how }]),
		];
	});
	return { ...block, pieces };
}

const READ = { allowedTags: githubTags };
/** What `markdown` begins with. `name`: what its card is called; a heading that says it again is left out. */
export function blocksOf(markdown: string, name = ""): readonly Block[] {
	const all = blocksIn(parse(markdown, READ)).slice(0, MOST + 1);
	const [first] = all;
	const blocks = (first?.kind === "heading" && isNamed(first.words, name) ? all.slice(1) : all).slice(0, MOST);
	const text = blocks.findIndex(({ kind }) => kind === "text");
	return blocks.map((block, at) => (at === text ? withFirst(block) : block));
}

/** So many letters have room in no row. */
const ROW = 240;
/** What `blocks` begin with, for a line of a row: words of the first paragraph, or else of a list. Never a heading. */
export const firstOf = (blocks: readonly Block[]): string =>
	(
		blocks.find(({ kind }) => kind === "text" || kind === "quote") ?? blocks.find(({ kind }) => kind !== "heading")
	)?.words.slice(0, ROW) ?? "";
/** `blocks` as one that runs on, for a few lines of them. */
export const runOn = (blocks: readonly Block[]): readonly Block[] =>
	blocks.length === 0
		? []
		: [
				{
					kind: "text",
					depth: 0,
					words: "",
					pieces: [{ words: blocks.map(({ words }) => words).join(" "), how: "plain" }],
				},
			];
