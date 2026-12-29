// What stands where on a grid as an operator is told it, and how it puts things in their places: at a spot, beside
// something, in a row, or all of a sector tidied up. Nobody who can't see the grid has to reckon for it. Pure.

import { invalid } from "@earendil-works/pi-roam/v1";
import { agentOf, type Board, cellOf, groupWith, linkedAs, membersOf, type OnGrid, sectorOf } from "../board.ts";
import { boundsOf, overlapping, type Placed, type Point, tidied } from "../geometry.ts";
import {
	type Arranged,
	type Arrangement,
	type Beside,
	EDGE,
	type Pin,
	type Show,
	type ShowWish,
	type Standing,
} from "../shapes.ts";
import { sure } from "../sure.ts";
import { MINUTE } from "../time.ts";
import { boxesOn, cellBox, freeSpot, isRoomFor, loosePins, type Size, spotBeside } from "./spots.ts";

/** Where something is to stand: at a spot, or beside something. */
export type Place = Point | Beside;

/** All that stands in sector `sector`. */
export function standingIn(board: Board, sector: string): Standing[] {
	const here = <T extends { readonly sector: string }>(all: readonly T[]) =>
		all.filter((each) => each.sector === sector);
	return [
		...here(board.agents)
			.filter(({ cell }) => cell === null)
			.map(({ id, name, x, y, w, h }): Standing => ({ id, name, kind: "agent", holds: [], x, y, w, h })),
		...here(loosePins(board)).map(
			({ id, name, x, y, w, h }): Standing => ({ id, name, kind: "note", holds: [], x, y, w, h }),
		),
		...here(board.groups).map(
			({ id, name, notes, x, y, w, h }): Standing => ({ id, name, kind: "group", holds: [], notes, x, y, w, h }),
		),
		...here(board.cells).map((cell): Standing => {
			const holds = membersOf(board, cell.id).map(({ id }) => id);
			return { id: cell.id, name: cell.name, kind: "cell", holds, ...cellBox(board, cell) };
		}),
	];
}

/** Which of `all` lie over each other, two by two. */
export const overlapsOf = (all: readonly Placed[]): [string, string][] =>
	all.flatMap((one, at) =>
		all.slice(at + 1).flatMap((other): [string, string][] => (overlapping(one, other) ? [[one.id, other.id]] : [])),
	);

/** What has the id `id`, with its place and its sector; refused for an agent in a cell, and what isn't there. */
function unitOf(board: Board, id: string): Standing & { readonly sector: string } {
	const agent = agentOf(board, id);
	const cell = cellOf(board, agent?.cell ?? null);
	if (agent !== undefined && cell !== undefined) {
		throw invalid(
			"args",
			`kurowire: ${agent.name} is a row of the cell ${cell.name} and has no place of its own; place the cell`,
		);
	}
	const group = groupWith(board, id);
	const note = board.pins.find((pin) => pin.id === id);
	if (group !== undefined && note !== undefined) {
		throw invalid(
			"args",
			`kurowire: ${note.name} is in the group ${group.name} and has no place of its own; place the group, or take it out`,
		);
	}
	const sector = (agent ?? note ?? board.groups.find((each) => each.id === id) ?? cellOf(board, id))?.sector;
	const unit = sector === undefined ? undefined : standingIn(board, sector).find((each) => each.id === id);
	if (sector === undefined || unit === undefined) {
		throw invalid("args", "kurowire: that is not on the grid any more");
	}
	return { ...unit, sector };
}

/** Where something of `size` stands in sector `sector` when it is put at `at`: beside something, where there is room. */
export function spotAt(board: Board, sector: string, size: Size, at: Place): Point {
	if (!("side" in at)) {
		return at;
	}
	const agent = agentOf(board, at.id);
	// Beside one in a cell is beside the cell, and beside a note in a group beside that.
	const other = unitOf(board, agent?.cell ?? linkedAs(board, at.id));
	if (other.sector !== sector) {
		throw invalid("args", `kurowire: ${agent?.name ?? other.name} stands in another sector`);
	}
	const spot = spotBeside(boxesOn(board, sector), other, size, at) ?? freeSpot(board, sector, size, other);
	checkEdge([spot]);
	return spot;
}

/** Refuses to put anything where the grid has ended. */
export function checkEdge(spots: readonly Point[]): void {
	if (spots.some(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)) > EDGE)) {
		throw invalid("args", `kurowire: that would be over the edge of the grid, which ends ${EDGE} units from 0, 0`);
	}
}

/** `board` without what `ids` name: as if that had no place yet. */
const cleared = (board: Board, ids: ReadonlySet<string>): Board => ({
	...board,
	agents: board.agents.filter(({ id }) => !ids.has(id)),
	pins: board.pins.filter(({ id }) => !ids.has(id)),
	groups: board.groups.filter(({ id }) => !ids.has(id)),
	cells: board.cells.filter(({ id }) => !ids.has(id)),
});

type Spots = ReadonlyMap<string, Point & Partial<Size> & { readonly grows?: boolean }>;

/**
 * `board` with its cards where `to` says. Sized once, a note no longer grows by itself, unless that is taken back (`grows`);
 * a cell is as large as what is in it.
 */
export function placed(board: Board, to: Spots): Board {
	const put = <T extends { readonly id: string }>(one: T): T => {
		const { grows: _grows, ...box } = to.get(one.id) ?? {};
		return { ...one, ...box };
	};
	const growsOn = ({ id, grows }: Pin) => {
		const { w, h, grows: again = grows && w === undefined && h === undefined } = to.get(id) ?? {};
		return again;
	};
	return {
		...board,
		agents: board.agents.map(put),
		pins: board.pins.map((pin) => ({ ...put(pin), grows: growsOn(pin) })),
		groups: board.groups.map(put),
		cells: board.cells.map((cell) => {
			const { x, y } = to.get(cell.id) ?? cell;
			return { ...cell, x, y };
		}),
	};
}

type Placing = Extract<Arrangement, { readonly kind: "place" }>["items"];

/** Places `items` one after the other: each finds those before it where they are now, and those after it nowhere yet. */
function placedAll(board: Board, items: Placing): Board {
	const waiting = new Set(items.map(({ id }) => id));
	let now = board;
	for (const { id, x, y, beside, w, h } of items) {
		const unit = unitOf(now, id);
		if (unit.kind === "cell" && (w !== undefined || h !== undefined)) {
			throw invalid("args", `kurowire: the cell ${unit.name} is as large as what is in it; it can only be moved`);
		}
		const size = { w: w ?? unit.w, h: h ?? unit.h };
		// Beside one that is still to be placed is beside where that stands now.
		const others = new Set([...waiting].filter((each) => each !== beside?.id));
		others.add(id);
		const spot =
			beside === undefined
				? { x: x ?? unit.x, y: y ?? unit.y }
				: spotAt(cleared(now, others), unit.sector, size, beside);
		waiting.delete(id);
		now = placed(
			now,
			new Map([[id, { ...spot, ...(w === undefined ? {} : { w }), ...(h === undefined ? {} : { h }) }]]),
		);
	}
	return now;
}

type Line = Extract<Arrangement, { readonly kind: "line" }>;
/** Room between those in a line, where nobody says: uplinks go between them. */
const APART = { x: 100, y: 60 };

/** How many stand side by side. */
const acrossOf = (as: Line["as"], many: number): number => {
	if (as === "row") {
		return many;
	}
	return as === "column" ? 1 : Math.ceil(Math.sqrt(many));
};

/** Lines up what `ids` name, each column as wide as its widest and each row as high as its highest. */
function linedUp(board: Board, { ids, as, x, y, gap }: Line): Board {
	const units = [...new Set(ids)].map((id) => unitOf(board, id));
	const first = sure(units[0]);
	if (units.some(({ sector }) => sector !== first.sector)) {
		throw invalid("args", "kurowire: those stand in different sectors, and each sector is a grid of its own");
	}
	const across = acrossOf(as, units.length);
	const apart = gap === undefined ? APART : { x: gap, y: gap };
	const wide = Array.from({ length: across }, (_, column) =>
		Math.max(...units.filter((_unit, at) => at % across === column).map(({ w }) => w)),
	);
	const high = Array.from({ length: Math.ceil(units.length / across) }, (_, row) =>
		Math.max(...units.slice(row * across, (row + 1) * across).map(({ h }) => h)),
	);
	const before = (sizes: readonly number[], at: number, room: number) =>
		sizes.slice(0, at).reduce((sum, size) => sum + size + room, 0);
	const inLine = units.map((unit, at) => ({
		...unit,
		x: before(wide, at % across, apart.x),
		y: before(high, Math.floor(at / across), apart.y),
	}));
	const others = cleared(board, new Set(units.map(({ id }) => id)));
	const start = startOf(others, first, { ...sure(boundsOf(inLine)), x, y });
	return placed(board, new Map(inLine.map((each) => [each.id, { x: start.x + each.x, y: start.y + each.y }])));
}

/** Where a line of cards begins: where it is said, else where its first stands, or near that where others are in the way. */
function startOf(
	others: Board,
	first: Standing & { readonly sector: string },
	{ x, y, w, h }: Size & { readonly x: number | undefined; readonly y: number | undefined },
): Point {
	const there = { x: x ?? first.x, y: y ?? first.y };
	if (x !== undefined || y !== undefined || isRoomFor(others, first.sector, { ...there, w, h })) {
		return there;
	}
	return freeSpot(others, first.sector, { w, h }, first);
}

/** Where all of `boxes` go tidied up, by the uplinks between them; one of an agent in a cell counts as the cell's. */
export function tidiedUp(
	{ agents, links }: Pick<OnGrid, "agents" | "links">,
	boxes: readonly Placed[],
): Map<string, Point> {
	const cells = new Map<string, string | null>(agents.map(({ id, cell }) => [id, cell]));
	const at = (id: string) => cells.get(id) ?? id;
	const joins = links.map(({ a, b }) => ({ a: at(a), b: at(b) })).filter(({ a, b }) => a !== b);
	return tidied(boxes, joins, new Set<string>(agents.filter(({ operator }) => operator).map(({ id }) => id)));
}

/** `board` arranged as `how` says. */
function changed(board: Board, how: Arrangement): Board {
	switch (how.kind) {
		case "place":
			return placedAll(board, how.items);
		case "line":
			return linedUp(board, how);
		case "tidy":
			return placed(board, tidiedUp(board, standingIn(board, how.sector)));
	}
}

/** Which cards an arrangement is about, by their ids; `sector`: the one they stand in. */
export function aboutOf(board: Board, how: Arrangement): { readonly sector: string; readonly ids: readonly string[] } {
	if (how.kind === "tidy") {
		return { sector: how.sector, ids: standingIn(board, how.sector).map(({ id }) => id) };
	}
	const ids = how.kind === "line" ? how.ids : how.items.map(({ id }) => id);
	return { sector: unitOf(board, sure(ids[0])).sector, ids };
}

/** What `wish` would have a person look at, in `own` where it says no sector. */
export function shown(board: Board, { sector, ids, ...how }: ShowWish, own: string): Show {
	const units = ids.map((id) => unitOf(board, agentOf(board, id)?.cell ?? linkedAs(board, id)));
	const where = sector ?? units[0]?.sector ?? own;
	if (sectorOf(board, where) === undefined) {
		throw invalid("args", "kurowire: that sector is closed");
	}
	const away = units.find((unit) => unit.sector !== where);
	if (away !== undefined) {
		throw invalid("args", `kurowire: ${away.name} stands in another sector, and one is seen at a time`);
	}
	return { sector: where, ids: [...new Set(units.map(({ id }) => id))], ...how };
}

/** How many arrangements can be taken back, and for how long what one operator goes on arranging is one. */
const KEPT = 10;
const ONE_GO = MINUTE;

const stands = ({ id, x, y, w, h }: Standing) => ({ id, x, y, w, h });
type Stood = Arranged["from"][number];
const sameStand = (a: Stood | undefined, b: Stood | undefined) =>
	a?.x === b?.x && a?.y === b?.y && a?.w === b?.w && a?.h === b?.h;

/** `board` arranged by an operator as `how` says, with where everything stood before: a person can take it back. */
export function arrange(board: Board, how: Arrangement, by: Pick<Arranged, "id" | "operator" | "by" | "at">): Board {
	const next = changed(board, how);
	const { sector } = aboutOf(board, how);
	const all = (of: Board) => of.sectors.flatMap((each) => standingIn(of, each.id).map(stands));
	const [before, now] = [all(board), new Map(all(next).map((each) => [each.id, each]))];
	const growing = new Set(board.pins.filter(({ grows }) => grows).map(({ id }) => id));
	const from = before
		.filter((each) => !sameStand(each, now.get(each.id)))
		.map((each) => (growing.has(each.id) ? { ...each, grows: true } : each));
	if (from.length === 0) {
		return board;
	}
	checkEdge([...now.values()]);
	const step: Arranged = { ...by, sector, began: by.at, from, to: from.map(({ id }) => sure(now.get(id))) };
	const last = board.arranged.at(-1);
	const goesOn = last !== undefined && isOneGo(last, step, before);
	return {
		...next,
		arranged: goesOn ? [...board.arranged.slice(0, -1), both(last, step)] : [...board.arranged, step].slice(-KEPT),
	};
}

/** Whether `next` only goes on with `last`: by the same operator, soon after, and all of that stands where it was put. */
const isOneGo = (last: Arranged, next: Arranged, before: readonly Stood[]): boolean =>
	last.operator === next.operator &&
	last.sector === next.sector &&
	next.at - last.at < ONE_GO &&
	last.to.every((put) =>
		sameStand(
			put,
			before.find(({ id }) => id === put.id),
		),
	);

/** Two arrangements as one: from where it all stood first to where it stands now. */
function both(last: Arranged, next: Arranged): Arranged {
	const isIn = (list: readonly Stood[], { id }: Stood) => list.some((each) => each.id === id);
	return {
		...last,
		at: next.at,
		from: [...last.from, ...next.from.filter((each) => !isIn(last.from, each))],
		to: [...last.to.filter((each) => !isIn(next.to, each)), ...next.to],
	};
}

/**
 * How `cards` are put back to `to`, one side of an arrangement, from `from`, its other: only what still stands there. What
 * somebody has moved since is theirs. A size goes along where that was changed.
 */
export const putBackTo = (
	{ from, to }: Pick<Arranged, "from" | "to">,
	cards: readonly Stood[],
): { id: string; x: number; y: number; w?: number; h?: number; grows?: boolean }[] =>
	to.flatMap(({ id, x, y, w, h, grows = false }) => {
		const [was, now] = [from, cards].map((list) => list.find((each) => each.id === id));
		const isSized = w !== was?.w || h !== was.h;
		if (was === undefined || now?.x !== was.x || now.y !== was.y) {
			return [];
		}
		if (!isSized) {
			return [{ id, x, y }];
		}
		return now.w === was.w && now.h === was.h ? [{ id, x, y, w, h, ...(grows ? { grows } : {}) }] : [];
	});
