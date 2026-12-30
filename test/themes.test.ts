// Every theme is held to the same: all of Pi's tokens filled, every variable of the parts given, letters one can read.
import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import { describe, it } from "node:test";
import { TINTS } from "../shapes.ts";
import { sure } from "../sure.ts";
import { DRAFTS } from "../themes/drafts.ts";
import { THEMES } from "../themes/list.ts";
import { partsOf, sheetOf, tokensOf } from "../themes/sheet.ts";
import type { Colour, Theme } from "../themes/theme.ts";
import { sorted } from "./lists.ts";
import "./proof.ts";

/** Each theme, and its day where it has one. */
const EACH = [...THEMES, ...DRAFTS];
const ALL: readonly Theme[] = EACH.flatMap((theme) => [theme, ...(theme.day === undefined ? [] : [theme.day])]);

/** What Pi itself has a theme keep: the colours of its charts and its mark, and that a round thing is round. */
const PIS = /-data-viz-|-logo-|-radius-full$/u;
/** How much letters stand out from what they stand on, by the rule for the web (WCAG AA). */
const READABLE = 4.5;

type Light = readonly [number, number, number];
const light = (colour: string): Light => {
	assert.match(colour, /^#[0-9a-f]{6}$/u, colour);
	return [1, 3, 5].map((at) => Number.parseInt(colour.slice(at, at + 2), 16)) as unknown as Light;
};
/** `percent` of `colour` over `ground`. */
const over = (colour: Light, percent: string, ground: Light): Light => {
	const share = Number.parseFloat(percent) / 100;
	return colour.map((part, at) => part * share + (ground[at] ?? 0) * (1 - share)) as unknown as Light;
};
const shine = (colour: Light): number => {
	const [r, g, b] = colour.map((part) => {
		const of = part / 255;
		return of <= 0.040_45 ? of / 12.92 : ((of + 0.055) / 1.055) ** 2.4;
	}) as [number, number, number];
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (one: Light, other: Light): number => {
	const [a, b] = [shine(one), shine(other)];
	return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

/** Code, on what it stands on; on a tinted note its comments and its signs are quiet letters (`kurowire.module.css`). */
function* codePairs(
	{ code, grounds, tint, tints }: Theme,
	paper: Light,
): Generator<readonly [what: string, letters: Light, ground: Light]> {
	const notes = Object.entries(tints).map(
		([name, colour]) => [`a ${name} note`, over(light(colour), tint.note, paper)] as const,
	);
	for (const [name, colour] of Object.entries(code)) {
		const isFaint = name === "comment" || name === "punctuation";
		const on = [["the grid", light(grounds.ground)], ["a card", paper], ...(isFaint ? [] : notes)] as const;
		for (const [where, ground] of on) {
			yield [`code: ${name} on ${where}`, light(colour), ground];
		}
	}
}

/** Each kind of letters, with every ground they stand on. */
function* pairs(theme: Theme): Generator<readonly [what: string, letters: Light, ground: Light]> {
	const { grounds, letters, large, tint, hues, operator, accent, bad, good, warn } = theme;
	const tones = { accent, bad, good, warn };
	const paper = light(grounds.paper);
	const operators = over(light(operator), tint.operator, paper);
	const open: readonly (readonly [string, Light])[] = [
		["the grid", light(grounds.ground)],
		["a card", paper],
		["a panel", light(grounds.side)],
		["an operator's card", operators],
		["a row one points at", over(light(letters.strong), "9%", light(grounds.ground))],
		...Object.entries(theme.tints).map(
			([name, colour]) => [`a ${name} note`, over(light(colour), tint.note, paper)] as const,
		),
		...hues.map((hue, at) => [`a cell in hue ${at + 1}`, over(light(hue), tint.cell, paper)] as const),
	];
	for (const [where, ground] of open) {
		yield [`letters on ${where}`, light(letters.strong), ground];
		yield [`quiet letters on ${where}`, light(letters.quiet), ground];
		for (const [name, tone] of Object.entries(tones)) {
			yield [`${name} on ${where}`, light(tone.letters), ground];
		}
	}
	yield* codePairs(theme, paper);
	for (const [at, hue] of [...hues, operator].entries()) {
		yield [`hue ${at + 1} on a card`, light(hue), paper];
		yield [`hue ${at + 1} on a panel`, light(hue), light(grounds.side)];
	}
	for (const [at, ground] of grounds.soft.entries()) {
		yield [`letters on a quiet button, state ${at + 1}`, light(letters.onSoft), light(ground)];
	}
	for (const [at, ground] of grounds.inverse.entries()) {
		yield [`letters on what is the other way round, state ${at + 1}`, light(letters.onInverse), light(ground)];
	}
	for (const [name, { fill, soft, onSoft }] of Object.entries(tones)) {
		for (const at of fill.keys()) {
			yield [`letters on ${name}, state ${at + 1}`, light(letters.onFill), light(fill[at] as Colour)];
			yield [`letters on quiet ${name}, state ${at + 1}`, light(onSoft), light(soft[at] as Colour)];
		}
	}
	for (const [where, ground] of Object.entries({ page: large.ground, card: large.paper })) {
		for (const [name, colour] of Object.entries({ letters: large.strong, quiet: large.quiet, code: large.code })) {
			yield [`${name} on the ${where} of one opened large`, light(colour), light(ground)];
		}
	}
	yield ["a heading on a panel", light(theme.words.heading.colour), light(grounds.side)];
}

const TOKENS = "node_modules/@earendil-works/design-tokens/dist/pi/tokens.css";
const OKLCH = /^oklch\((?<l>[\d.]+)% (?<c>[\d.]+) (?<h>[\d.]+)\)$/u;
const NAMED = /^var\((?<name>--[\w-]+)\)$/u;

/** Pi's own colours, by night or by day, as a screen shows them. */
async function piColours(scheme: "dark" | "light"): Promise<(token: string) => Light> {
	const css = await readFile(TOKENS, "utf8");
	const blockOf = (selector: string) => {
		const from = css.indexOf(`\n${selector} {`);
		assert.notEqual(from, -1, selector);
		return css.slice(from, css.indexOf("\n}", from));
	};
	const said = [blockOf(":root"), ...(scheme === "dark" ? [blockOf(':root[data-color-scheme="dark"]')] : [])];
	const all = new Map(
		said.flatMap((block) =>
			[...block.matchAll(/(?<name>--[\w-]+):\s*(?<value>[^;]+);/gu)].map(({ groups }) => [
				groups?.name,
				groups?.value,
			]),
		),
	);
	const of = (token: string): Light => {
		const value = all.get(token) ?? "";
		const other = NAMED.exec(value)?.groups?.name;
		return other === undefined ? shown(value) : of(other);
	};
	return of;
}

/** `oklch(…)` in red, green and blue (https://bottosson.github.io/posts/oklab). */
function shown(value: string): Light {
	if (value.startsWith("#")) {
		return light(value);
	}
	const { l, c, h } = OKLCH.exec(value)?.groups ?? {};
	assert.ok(l !== undefined, value);
	const [bright, much, turn] = [Number(l) / 100, Number(c), (Number(h) * Math.PI) / 180];
	const [a, b] = [much * Math.cos(turn), much * Math.sin(turn)];
	const [long, middle, short] = [
		bright + 0.396_337_777_4 * a + 0.215_803_757_3 * b,
		bright - 0.105_561_345_8 * a - 0.063_854_172_8 * b,
		bright - 0.089_484_177_5 * a - 1.291_485_548 * b,
	].map((part) => part ** 3) as [number, number, number];
	return [
		4.076_741_662_1 * long - 3.307_711_591_3 * middle + 0.230_969_929_2 * short,
		-1.268_438_004_6 * long + 2.609_757_401_1 * middle - 0.341_319_396_5 * short,
		-0.004_196_086_3 * long - 0.703_418_614_7 * middle + 1.707_614_701 * short,
	].map((part) => {
		const lit = Math.min(1, Math.max(0, part));
		return 255 * (lit <= 0.003_130_8 ? 12.92 * lit : 1.055 * lit ** (1 / 2.4) - 0.055);
	}) as unknown as Light;
}

const stylesheets = async (): Promise<readonly (readonly [string, string])[]> => {
	const files: string[] = [];
	for await (const file of glob("**/*.css", { exclude: (name) => name === "node_modules" || name === "site" })) {
		files.push(file);
	}
	return Promise.all(files.map(async (file) => [file, await readFile(file, "utf8")] as const));
};

describe("the themes", () => {
	it("have an id, a name and a line of their own", () => {
		assert.equal(new Set(ALL.map(({ id }) => id)).size, ALL.length);
		for (const by of ["name", "hint"] as const) {
			assert.equal(new Set(EACH.map((theme) => theme[by])).size, EACH.length, by);
		}
		for (const { scheme, day } of EACH) {
			assert.ok(day === undefined || (scheme === "dark" && day.scheme === "light"));
		}
		for (const { id } of ALL) {
			assert.match(id, /^[a-z]+(?:-[a-z]+)*$/u);
		}
	});
	it("fill every colour, corner and shadow Pi has", async () => {
		const tokens = await readFile("node_modules/@earendil-works/design-tokens/dist/pi/tokens.css", "utf8");
		const names = new Set(tokens.match(/--semantic-(?:color|shadow|dimension-radius)-[\w-]+(?=:)/gu));
		const asked = [...names].filter((name) => !PIS.test(name));
		assert.ok(asked.length > 100);
		for (const theme of ALL) {
			const given = tokensOf(theme);
			assert.deepEqual(
				asked.filter((name) => given[name] === undefined),
				[],
				theme.name,
			);
			assert.ok(
				Object.values({ ...given, ...partsOf(theme) }).every((value) => value !== ""),
				theme.name,
			);
		}
	});
	it("give what the parts read and nothing else, and no part names one", async () => {
		const [any] = ALL;
		assert.ok(any);
		const sheets = await stylesheets();
		const read = new Set<string>();
		const naming: string[] = [];
		for (const [file, text] of sheets) {
			for (const name of text.match(/(?<=var\(\s*)--kurowire-[\w-]+/gu) ?? []) {
				read.add(name);
			}
			if (/data-kurowire-(?:theme|neon)/u.test(text)) {
				naming.push(file);
			}
		}
		// No theme's to say: how far the grid is zoomed out, and what an agent's eyes are like in all of them.
		for (const own of ["--kurowire-unzoom", "--kurowire-calls", "--kurowire-hurt"]) {
			read.delete(own);
		}
		assert.deepEqual(sorted([...read]), sorted(Object.keys(partsOf(any))));
		assert.deepEqual(naming, []);
	});
	for (const theme of ALL) {
		it(`can be read on every ground: ${theme.id}`, () => {
			const weak = [...pairs(theme)]
				.map(([what, letters, ground]) => [what, contrast(letters, ground)] as const)
				.filter(([, by]) => by < READABLE)
				.map(([what, by]) => `${what}: ${by.toFixed(2)}`);
			assert.deepEqual(weak, []);
		});
	}
	it("leave a tinted note as readable in Pi's own look, light and dark", async () => {
		const css = await readFile("kurowire.module.css", "utf8");
		for (const scheme of ["light", "dark"] as const) {
			const colour = await piColours(scheme);
			const percent = sure(/--kurowire-note-tint, (?<percent>\d+%)/u.exec(css)?.groups?.percent);
			const paper = colour("--semantic-color-background-surface");
			const text = "--semantic-color-text-";
			const code = ["function", "keyword", "number", "string", "type", "variable"].map((name) => `code-${name}`);
			const weak = TINTS.flatMap((tint) => {
				const token = sure(
					new RegExp(`--kurowire-tint-${tint}, var\\((?<token>[^)]+)`, "u").exec(css)?.groups?.token,
				);
				const ground = over(colour(token), percent, paper);
				return ["primary", "secondary", "link", "positive", "negative", "warning", "code", ...code]
					.map((name) => [`${name} on ${tint}`, contrast(colour(`${text}${name}`), ground)] as const)
					.filter(([, by]) => by < READABLE)
					.map(([what, by]) => `${what}: ${by.toFixed(2)}`);
			});
			assert.deepEqual(weak, [], scheme);
		}
	});
	it("say all of it under the root's mark, so that nothing is left without it", () => {
		for (const theme of EACH) {
			for (const selector of sheetOf(theme)
				.replaceAll(/@media [^{]+\{/gu, "")
				.match(/(?<=^|\})[^{}]+(?=\{)/gu) ?? []) {
				if (selector.trim() === "") {
					continue;
				}
				for (const each of selector.split(",")) {
					assert.match(each.trim(), /^:root\[data-kurowire-theme\]/u);
				}
			}
		}
	});
});
