// How much a card says, by how large it is on the screen. All of it stands here, for the desk and for the phone, so that each step
// ends where the next one begins: nothing on a card gets smaller as one comes nearer, or larger as one goes away. How large its
// letters, its corner and its edge are between two steps is said in the stylesheets, by the same numbers. Pure, in pixels of the
// screen for letters of the usual size.

import type { Box } from "../geometry.ts";
import { sure } from "../sure.ts";

/** `near`: what it holds; from afar, `glance`: who it is and what that does; `name`: that alone; `mark`: nothing but its colour. */
export type Level = "near" | "glance" | "name" | "mark";
type Size = Pick<Box, "w" | "h">;

/** How large a card is on the screen from which on it says so much. */
const FROM = {
	/** A finger hits it, and a name has room for five letters. */
	name: { w: 46, h: 22 },
	/** What it does has room for a dozen letters in a line. */
	glance: { w: 90, h: 44 },
	/** Thirty letters in a line: one can read what was said last. */
	near: { w: 200, h: 0 },
} as const satisfies Readonly<Record<Exclude<Level, "mark">, Size>>;
/** Letters larger than so much take no more room to be read: the screen of a phone isn't wider. */
const LARGEST = 1.6;
/** From so wide on a name stands beside its sign, and what a card holds in rows below that. */
const WIDE = 130;
/** From half the grid's own size on a desk shows what a card holds, however large that is: there one can come as near as one likes. */
export const HALF = 0.5;
/** On its way away a card says as much until it is so much smaller: where a view rests right on a step it would go back and forth. */
const STAYS = 0.94;

const NEARER = ["mark", "name", "glance", "near"] as const satisfies readonly Level[];
const isAsFar = (was: Level | undefined, level: Level): boolean =>
	was !== undefined && NEARER.indexOf(was) >= NEARER.indexOf(level);

/** How far away one looks from: `letters`: how much larger than usual they are; `was`: what the card said last. */
export interface Distance {
	readonly zoom: number;
	readonly letters: number;
	readonly was?: Level | undefined;
}

/** What there is room for on a card of that size. */
export function levelOn({ w, h }: Size, { zoom, letters, was }: Distance): Level {
	const has = (level: keyof typeof FROM): boolean => {
		// Larger letters need more room, as if the card were that much smaller.
		const by = (isAsFar(was, level) ? STAYS : 1) * (level === "near" ? Math.min(letters, LARGEST) : letters);
		return w * zoom >= FROM[level].w * by && h * zoom >= FROM[level].h * by;
	};
	return (["near", "glance", "name"] as const).find(has) ?? "mark";
}

/** The same on a desk. */
export function levelAtDesk(size: Size, from: Distance): Level {
	if (from.zoom >= HALF * (from.was === "near" ? STAYS : 1)) {
		return "near";
	}
	const level = levelOn(size, from);
	return level === "near" ? "glance" : level;
}

/** Whether a card is wide enough for a name beside its sign; `was`: whether it was. */
export const isWide = ({ w }: Size, { zoom, letters }: Distance, was: boolean): boolean =>
	(w * zoom) / letters >= WIDE * (was ? STAYS : 1);

/** How high a card is for one line of what it does, and for its role and a second line. */
const HIGH = { line: 68, more: 100 };
/** How much of a glance there is room for by how high a card is: a `flat` one has the least. */
export type Room = "full" | "low" | "flat";
export function roomOn({ h }: Pick<Size, "h">, { zoom, letters }: Distance): Room {
	const high = (h * zoom) / letters;
	if (high < HIGH.line) {
		return "flat";
	}
	return high < HIGH.more ? "low" : "full";
}

/** What is clear at each edge, and how much more of it a round corner takes. */
const EDGE = { least: 6, of: 0.6 };
/** The least a corner is, where the theme has one. */
const CORNER = 3;
const edgeAt = (corner: number, zoom: number): number =>
	EDGE.least + EDGE.of * Math.min(corner, Math.max(CORNER, corner * zoom));

/** What an agent's card has beside what it was asked to do: its head, two lines of what it does, and its plan; and how high a line is. */
const BESIDE = 72;
const LINE = 13.75;
/** More of it nobody reads from there. */
const MOST = 6;
/** How many lines of what its agent was asked to do a card has room for in a glance. */
export function linesOn({ h }: Pick<Size, "h">, { zoom, letters }: Distance, corner: number): number {
	const room = h * zoom - 2 * edgeAt(corner, zoom) - BESIDE * letters;
	return Math.min(MOST, Math.max(0, Math.floor(room / (LINE * letters))));
}

/**
 * What an agent's card says from afar on a desk, by how high it is: all of it, with what it does just now; its head and its foot;
 * or its head alone, how it does beside its face. `beside`: how high that is without what it was asked to do, which has the rest.
 */
const SAYS = [
	{ has: "all", from: 143, beside: 142, most: 3 },
	{ has: "foot", from: 99, beside: 105, most: 2 },
	{ has: "head", from: 0, beside: 61, most: 3 },
] as const;
const DESK_LINE = 15.6;
/** What it says, and in how many lines what it was asked to do, as `foot 2`. */
export function saysOn({ w, h }: Size, { zoom, letters }: Distance): string {
	const high = (h * zoom) / letters;
	const isNarrow = (w * zoom) / letters < WIDE;
	const { has, beside, most } = sure(SAYS.find((each) => high >= each.from && (each.has === "head" || !isNarrow)));
	return `${has} ${Math.min(most, Math.max(0, Math.floor((high - beside) / DESK_LINE)))}`;
}

/** From so wide on what a card holds stands there in letters one reads, in rows as high as a finger needs. */
const READ = 260;
/** How much lower than its place a group lies on the grid: above it look out the edges of two more sheets (`groups/stack.tsx`). */
export const STACK = 24;
/**
 * What a card that holds several has, at 130 wide and from 260 on, in pixels: its head, below what is clear at the edge; in a row
 * what is clear, a name, and a line of words; and how high a row is at least. A note's is high enough for a finger, unless all of
 * them have room as they can just be read; an agent's is there to be seen, by its face.
 */
const HOLDS = {
	head: { far: 18, near: 29 },
	clear: { far: 0, near: 6 },
	name: { far: 15, near: 22 },
	line: { far: 15, near: 17 },
};
const FACE = { far: 20, near: 32 };
const ROW = {
	notes: { hit: { far: 22, near: 44 }, read: { far: 18, near: 30 } },
	agents: { hit: FACE, read: FACE },
};
/** A card lower than that at 260 wide has next to no room for rows a finger hits: it has them lower. */
const LOW = 240;
/** What is clear below the last row. */
const BELOW = 5;
/** More lines of one thing nobody reads from there. */
const FULL = 24;

/**
 * How many of `many` rows a card shows, each whole and all as high, so that they fill it, and how many lines of words each has
 * below its name. Where not all have room the last place says how many more there are, and where that left but one, none does.
 * `corner`: the theme's own.
 */
export function rowsOn(
	{ w, h }: Size,
	{ zoom, letters }: Distance,
	{ corner, many, of }: { readonly corner: number; readonly many: number; readonly of: "notes" | "agents" },
): { readonly rows: number; readonly lines: number } {
	const wide = (w * zoom) / letters;
	const part = Math.min(1, Math.max(0, (wide - WIDE) / (READ - WIDE)));
	// Larger than the grid has it, all of it goes with the card once it is as large as it gets.
	const by = Math.max(1, Math.min(zoom, wide / READ)) * letters;
	const high = ({ far, near }: typeof FACE): number => (far + (near - far) * part) * by;
	const front = (h - (of === "notes" ? STACK : 0)) * zoom;
	const room = front - edgeAt(corner, zoom) - high(HOLDS.head) - BELOW * by;
	const { hit, read } = ROW[of];
	const isLower = Math.floor(room / high(read)) >= many || (h * READ) / w < LOW;
	const fit = Math.floor(room / high(isLower ? read : hit));
	// Never one more: that one has the room itself.
	const few = fit > 2 ? fit - 1 : 0;
	const rows = fit >= many ? many : few;
	if (rows === 0) {
		return { rows, lines: 0 };
	}
	const each = room / (rows < many ? rows + 1 : rows);
	const lines = Math.floor((each - high(HOLDS.clear) - high(HOLDS.name)) / high(HOLDS.line));
	return { rows, lines: Math.min(FULL, Math.max(0, lines)) };
}
