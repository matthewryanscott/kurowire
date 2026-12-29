// Where things stand on a grid: how large each card is, and where a new one finds room.

import { type Board, membersOf, type OnGrid } from "../board.ts";
import { onUnit, UNIT } from "../geometry.ts";
import { highest } from "../lists.ts";
import type { Beside, Cell, Pin } from "../shapes.ts";

export const CARD = { w: 420, h: 520 };

/** One an operator spawns: lower, so its crew stands beside it in one look. */
export const CREW_CARD = { w: 420, h: 340 };

/** A note with nothing in it yet; one with text is as large as that needs (`note-size.ts`). */
export const NOTE = { w: 340, h: 300 };

const GAP = 100;

/** What a cell's card takes: its width, its head, what it is for, a row for each agent, its foot. */
export const CELL = { w: 340, head: 62, goal: 44, row: 50, nobody: 78, foot: 42 } as const;

export const cellSize = (members: number, goal: boolean) => ({
	w: CELL.w as number,
	h: CELL.head + (goal ? CELL.goal : 0) + (members === 0 ? CELL.nobody : members * CELL.row) + CELL.foot,
});

export interface Size {
	readonly w: number;
	readonly h: number;
}
interface Spot {
	readonly x: number;
	readonly y: number;
}
type Box = Spot & Size;

/** Where cell `cell` is, and how large. */
export const cellBox = (board: Pick<OnGrid, "agents">, { id, x, y, goal }: Cell): Box => ({
	x,
	y,
	...cellSize(membersOf(board, id).length, goal !== ""),
});

/** The notes with a card of their own: in no group. */
export function loosePins({ pins, groups }: Pick<OnGrid, "pins" | "groups">): readonly Pin[] {
	const grouped = new Set(groups.flatMap(({ notes }) => notes));
	return grouped.size === 0 ? pins : pins.filter(({ id }) => !grouped.has(id));
}

/** The cards of a grid, as the server or a page has them. */
type Cards = { readonly [K in "agents" | "pins" | "groups" | "cells"]: readonly Board[K][number][] };

/** Everything drawn in sector `sector`: an agent in a cell is a row of its card, and so is a note in a group. */
export const boxesOn = (board: Cards, sector: string): Box[] => [
	...board.agents.filter((agent) => agent.sector === sector && agent.cell === null),
	...loosePins(board).filter((pin) => pin.sector === sector),
	...board.groups.filter((group) => group.sector === sector),
	...board.cells.filter((cell) => cell.sector === sector).map((cell) => cellBox(board, cell)),
];

const overlaps = (a: Box, b: Box, gap: number) =>
	a.x < b.x + b.w + gap && a.x + a.w + gap > b.x && a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;

/** Whether a card of `size` at `spot` keeps clear of `boxes`. `size` may be a whole card, with a place of its own: `spot` counts. */
const isClear = (boxes: readonly Box[], size: Size, { x, y }: Spot, gap = UNIT) =>
	boxes.every((box) => !overlaps(box, { w: size.w, h: size.h, x, y }, gap));

/** Whether there is room for `box` in sector `sector`, `gap` off everything there. */
export const isRoomFor = (board: Cards, sector: string, box: Box, gap = UNIT) =>
	isClear(boxesOn(board, sector), box, box, gap);

/**
 * How large note `pin` gets for what it says, `wanted` by width, without coming near anything beside or below it: wider
 * first, then higher; never smaller than it is.
 */
export function roomToGrow(board: Board, pin: Pin, wanted: (w?: number) => Size): Size {
	const others = boxesOn({ ...board, pins: board.pins.filter(({ id }) => id !== pin.id) }, pin.sector);
	const wide = Math.max(pin.w, wanted().w);
	const w = isClear(others, { w: wide, h: pin.h }, pin) ? wide : pin.w;
	const below = others.filter((box) => box.y >= pin.y + pin.h && overlaps(box, { ...pin, w, y: box.y }, UNIT));
	const room = Math.min(...below.map(({ y }) => y - UNIT - pin.y));
	return { w, h: Math.max(pin.h, Math.min(room, wanted(w).h)) };
}

/** How many cards a column takes before the next one starts. */
const COLUMN = 6;

/** A free spot of `size` in sector `sector`: beside `near` where given, else after what is there. */
export function freeSpot(board: Cards, sector: string, size: Size, near?: Box): Spot {
	const boxes = boxesOn(board, sector);
	const from = near ?? highest(boxes, ({ x, w }) => x + w);
	if (boxes.length === 0 || from === undefined) {
		return { x: 0, y: 0 };
	}
	// Right of it, then down that column, then the next column.
	for (let column = 0; ; column++) {
		const x = onUnit(from.x + from.w + GAP + column * (size.w + GAP));
		for (let row = 0; row < COLUMN; row++) {
			// Level with it, then alternately below and above.
			const step = Math.ceil(row / 2) * (row % 2 === 1 ? 1 : -1);
			const spot = { x, y: onUnit(from.y + step * (size.h + GAP / 2)) };
			if (isClear(boxes, size, spot)) {
				return spot;
			}
		}
	}
}

/** How many places along a side are tried before one further out, the nearest first, and how far out it goes. */
const ALONG = [0, 1, -1, 2, -2];
const OUT = 20;
/** Room left between two that stand side by side, and one above the other. */
const BESIDE = { x: GAP, y: 60 };

/** A free spot of `size` on one side of `other`, level with it if there is room; `undefined`: that side is full. */
export function spotBeside(
	boxes: readonly Box[],
	other: Box,
	size: Size,
	{ side, gap }: Pick<Beside, "side" | "gap">,
): Spot | undefined {
	const isSideways = side === "right" || side === "left";
	const room = gap ?? (isSideways ? BESIDE.x : BESIDE.y);
	const [step, aside] = isSideways ? [size.w + room, size.h + BESIDE.y] : [size.h + room, size.w + BESIDE.x];
	for (let out = 0; out < OUT; out++) {
		const from = {
			right: other.x + other.w + room + out * step,
			left: other.x - size.w - room - out * step,
			below: other.y + other.h + room + out * step,
			above: other.y - size.h - room - out * step,
		}[side];
		for (const along of ALONG) {
			const spot = isSideways ? { x: from, y: other.y + along * aside } : { x: other.x + along * aside, y: from };
			if (isClear(boxes, size, spot, Math.min(room, UNIT))) {
				return spot;
			}
		}
	}
	return undefined;
}

/** How many rings of cards a crew may have around its operator before the next goes anywhere there is room. */
const RINGS = 40;
/** Which rows of a side each ring fills, the nearest first: three beside the operator, then up and down, then outward. */
const ROWS: readonly (readonly number[])[] = [
	[0, 1, -1],
	[2, -2],
];
const FURTHER = [0, 1, -1, 2, -2];

/** The places for a card of `size` around `lead`, each as near as it can be. */
function* aroundLead(lead: Box, size: Size): Generator<Spot> {
	const level = onUnit(lead.y + (lead.h - size.h) / 2);
	const step = Math.ceil((size.h + GAP / 2) / UNIT) * UNIT;
	for (let ring = 0; ring < RINGS; ring++) {
		const out = GAP + Math.max(0, ring - 1) * (size.w + GAP);
		for (const x of [lead.x + lead.w + out, lead.x - size.w - out]) {
			for (const row of ROWS[ring] ?? FURTHER) {
				yield { x: onUnit(x), y: level + row * step };
			}
		}
	}
}

/**
 * A free spot of `size` in the crew around `lead`: right of it, then left, three to a side before it grows up and down
 * and outward, so each is as near as it can be and its uplink has no card to go round.
 */
export function crewSpot(board: Board, lead: Box & { readonly sector: string }, size: Size): Spot {
	const boxes = boxesOn(board, lead.sector);
	for (const spot of aroundLead(lead, size)) {
		if (isClear(boxes, size, spot)) {
			return spot;
		}
	}
	return freeSpot(board, lead.sector, size, lead);
}
