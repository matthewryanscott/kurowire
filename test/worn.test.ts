// No part has a colour, a corner, a shadow or letters of its own: each has them from the theme, with Pi's look in its place where
// there is none, or from Pi. What has one all the same is named here, with why.
import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { sorted } from "./lists.ts";
import "./proof.ts";
import { stylesheets } from "./stylesheets.ts";

/** What says a value of its own, as "file: what it says", and why it may. */
const OWN: Readonly<Record<string, string>> = {
	"glance/glance.module.css: color: #d97757": "the colour of who makes the model",
	"glance/glance.module.css: color: #4285f4": "the colour of who makes the model",
	"glance/glance.module.css: color: #fa520f": "the colour of who makes the model",
	"glance/glance.module.css: color: #4d6bfe": "the colour of who makes the model",
	"runs/runs.module.css: border-radius: 0.14em":
		"a square of seven pixels, less hard: it says what it is by its shape",
	"sheets/sheets.module.css: font: -apple-system-caption1":
		"never seen: it asks the phone how large its small letters are",
	"controls/minimap.tsx: rx={1.5}": "cards of a few pixels, less hard",
	"controls/minimap.tsx: rx={2}": "a frame around cards of a few pixels",
	'sketch.tsx: rx="26"': "a card as large as a fingernail: one pixel round",
};

const COMMENT = /\/\*[\s\S]*?\*\//gu;
const DECLARED = /(?<name>--[\w-]+|[a-z-]+)\s*:\s*(?<value>[^;{}]+);/gu;
const COLOUR =
	/#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|hwb|lab|lch|oklab|oklch|color)a?\(|(?<![\w-])(?:white|black|gr[ae]y|red|green|blue|yellow|orange|purple|pink|brown|navy|teal|silver|gold)(?![\w-])/iu;
/** Says how much of something is seen, not in which colour. */
const MASK = /^(?:-webkit-)?mask/u;
/** Names a place or a movement, which may be called like a colour. */
const NAMES = /^(?:grid|animation|transition|will-change|content|container|view)/u;
const LENGTH = /(?<![\w.-])(?<much>[\d.]+)(?<unit>px|em|rem|%)?(?![\w.-])/gu;
/** How round something is that is round altogether, and what nobody sees. */
const [ROUND, UNSEEN] = [99, 2];
const ASKED = "var(--kurowire-";

/** `value` without what each variable of the theme's has in its place where there is no theme: that is Pi's look. */
function worn(value: string): string {
	const from = value.indexOf(ASKED);
	if (from === -1) {
		return value;
	}
	let [open, to] = [1, from + ASKED.length];
	while (open > 0 && to < value.length) {
		open += Number(value[to] === "(") - Number(value[to] === ")");
		to += 1;
	}
	return `${value.slice(0, from)}var(--theme)${worn(value.slice(to))}`;
}
/** Whether `value` rounds a corner by itself: not by a variable, more than is seen, and it isn't round altogether. */
const rounds = (value: string): boolean =>
	!value.includes("var(") &&
	[...value.matchAll(LENGTH)].some(({ groups }) => {
		const { much, unit } = groups ?? {};
		const round = Number(much);
		return unit !== "%" && (unit === "px" ? round > UNSEEN && round < ROUND : round > 0);
	});

/** Whether `name: value` is a part's own word on how it looks. */
function isOwn(name: string, value: string): boolean {
	// The theme's own variable, with Pi's look for it, said once for all who ask.
	if (name.startsWith("--kurowire-") || MASK.test(name) || NAMES.test(name)) {
		return false;
	}
	const said = worn(value);
	if (name === "letter-spacing") {
		return !(said.includes("var(") || said === "inherit" || said === "normal");
	}
	if (name === "font" || name === "font-family") {
		return !(said.includes("var(") || said === "inherit");
	}
	return name.endsWith("radius") ? rounds(said) : COLOUR.test(said);
}

const DRAWN =
	/\b(?:rx|ry)=(?:"[\d.]+"|\{[\d.]+\})|#[0-9a-f]{6}\b|\brgba?\(|\b(?:fontFamily|borderRadius|boxShadow)\b/giu;
/** The components. What an icon is made of is its drawing. */
async function drawn(): Promise<readonly string[]> {
	const said: string[] = [];
	const others = new Set(["node_modules", "site", "test", "themes", "icons.tsx"]);
	for await (const file of glob("**/*.tsx", { exclude: (name) => others.has(name) })) {
		const text = await readFile(file, "utf8");
		said.push(...[...text.matchAll(DRAWN)].map(([own]) => `${file}: ${own}`));
	}
	return said;
}

describe("what the parts wear", () => {
	it("is the theme's or Pi's: no part has a colour, a corner, a shadow or letters of its own", async () => {
		const own = await drawn();
		const said = (await stylesheets()).flatMap(([file, text]) =>
			[...text.replaceAll(COMMENT, "").matchAll(DECLARED)].flatMap(({ groups }) => {
				const { name = "", value = "" } = groups ?? {};
				const plain = value.replaceAll(/\s+/gu, " ").trim();
				return isOwn(name, plain) ? [`${file}: ${name}: ${plain}`] : [];
			}),
		);
		assert.deepEqual(sorted([...new Set([...own, ...said])]), sorted(Object.keys(OWN)));
	});
});
