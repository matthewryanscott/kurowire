// Every theme is held to the same: all of Pi's tokens filled, every variable of the parts given, letters one can read.
import assert from "node:assert/strict";
import { glob, readFile } from "node:fs/promises";
import { describe, it } from "node:test";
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
		// How far the grid is zoomed out: no theme's to say.
		read.delete("--kurowire-unzoom");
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
