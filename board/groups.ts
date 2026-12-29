// Notes on one card: put together, taken out again, and who sees them by that. Each change answers the grid as it is then,
// the same one where nothing changes. Pure.

import { invalid, type ThingId } from "@earendil-works/pi-roam/v1";
import { type Board, groupWith, linkedAs, pinJoined, sameLink } from "../board.ts";
import type { Point } from "../geometry.ts";
import {
	GROUP_LEAST,
	type Group,
	type Grouping,
	type Link,
	NAME_MAX,
	type Pin,
	type SeenAnew,
	type Tint,
} from "../shapes.ts";
import { sure } from "../sure.ts";
import { plainWords } from "../words.ts";
import { type Place, spotAt } from "./arranging.ts";
import { withLink } from "./changes.ts";
import { pinsOf, scopeIn } from "./desk.ts";
import { freeName, takenOn } from "./names.ts";
import { freeSpot, isRoomFor, NOTE, type Size } from "./spots.ts";

/** What the list of a group takes beside the note that is open; and how wide a group is at least to show both. */
export const LIST = 240;
export const BOTH = 540;
/** The least height of a new one: a few rows, and enough of a note to read. */
const HIGH = 340;

const groupOf = ({ groups }: Pick<Board, "groups">, id: string) => groups.find((group) => group.id === id);

/** Group `id`; refused once it is gone. */
export function groupThere(board: Board, id: string): Group {
	const group = groupOf(board, id);
	if (group === undefined) {
		throw invalid("args", "kurowire: that group is not on the grid any more");
	}
	return group;
}

/** The notes `ids`, each once, in this order; refused where one is gone. */
const notesThere = (board: Board, ids: readonly string[]): Pin[] =>
	[...new Set(ids)].map((id) => {
		const pin = board.pins.find((each) => each.id === id);
		if (pin === undefined) {
			throw invalid("args", "kurowire: that note is not on the grid any more");
		}
		return pin;
	});

const leaving = (groups: readonly Group[], gone: readonly string[]): Group[] =>
	groups.map((group) =>
		group.notes.some((id) => gone.includes(id))
			? { ...group, notes: group.notes.filter((id) => !gone.includes(id)) }
			: group,
	);

export interface Joining {
	readonly notes: readonly string[];
	/** The group they join, or a note with a card of its own that they make one with. */
	readonly into?: string | undefined;
	/** Before which of those in it they come; left out: after all. */
	readonly before?: string | undefined;
	/** The id of the group, where it is a new one, and what it is called. */
	readonly id: string;
	readonly name?: string | undefined;
	readonly at?: Place | undefined;
}

/**
 * `board` with notes in a group. What they are put onto decides who sees them: they take that on. The uplinks of all count
 * for the group, but for one that a person cut from it, which an operator (`by`) doesn't bring back.
 */
export function grouped(board: Board, wanted: Joining, by: "person" | "operator"): Board {
	const { notes, into = "", before } = wanted;
	const old = groupOf(board, into);
	if (old === undefined) {
		return withGroup(board, wanted, by);
	}
	const coming = notesThere(board, notes);
	const ids = coming.map(({ id }) => id);
	checkTogether([old, ...coming]);
	const groups = leaving(board.groups, ids).map((group) => {
		if (group.id !== old.id) {
			return group;
		}
		const at = before === undefined ? -1 : group.notes.indexOf(before);
		return { ...group, notes: group.notes.toSpliced(at === -1 ? group.notes.length : at, 0, ...ids) };
	});
	const joining = ids.filter((id) => !old.notes.includes(id));
	return withLinksOf(
		{ ...board, groups },
		old.id,
		joining.map((id) => linkedAs(board, id)),
		by,
	);
}

/** `board` with group `id` linked with whatever one of `ends` is linked with. */
function withLinksOf(board: Board, id: string, ends: readonly string[], by: "person" | "operator"): Board {
	const isCut = (end: string) => board.severed.some((pair) => sameLink(pair, id, end));
	return board.links
		.flatMap(({ a, b }) => [...(ends.includes(a) ? [b] : []), ...(ends.includes(b) ? [a] : [])])
		.filter((end) => by === "person" || !isCut(end))
		.reduce((next, end) => withLink(next, id, end, by), board);
}

function checkTogether(all: readonly { readonly sector: string }[]): void {
	if (all.some(({ sector }) => sector !== all[0]?.sector)) {
		throw invalid("args", "kurowire: those stand in different sectors, and each sector is a grid of its own");
	}
}

/** `board` with a new group where its first note stood, seen by whoever sees that one. */
function withGroup(board: Board, { notes, into, id, name, at }: Joining, by: "person" | "operator"): Board {
	const all = notesThere(board, [...(into === undefined || into === "" ? [] : [into]), ...notes]);
	const first = sure(all[0]);
	if (all.length < GROUP_LEAST) {
		throw invalid("args", "kurowire: a group is of two notes or more");
	}
	checkTogether(all);
	const ids = all.map((pin) => pin.id);
	const [{ tint } = first] = all;
	const others = {
		...board,
		groups: leaving(board.groups, ids),
		pins: board.pins.filter((pin) => !ids.includes(pin.id)),
	};
	const wide: Size = {
		w: LIST + Math.max(NOTE.w, ...all.map(({ w }) => w)),
		h: Math.max(HIGH, ...all.map(({ h }) => h)),
	};
	const from = groupWith(board, first.id) ?? first;
	const names = [...takenOn(board), ...board.pins.map((pin) => pin.name)];
	const group: Group = {
		id,
		name: name ?? freeName(names, `${plainWords(first.name).slice(0, NAMED_MAX)}${MORE}`),
		sector: first.sector,
		scope: from.scope === "linked" ? "linked" : "grid",
		notes: ids,
		...(tint !== undefined && all.every((pin) => pin.tint === tint) ? { tint } : {}),
		...sized(others, { ...from, sector: first.sector }, wide, at),
	};
	const made = { ...board, groups: [...others.groups, group] };
	return withLinksOf(
		made,
		id,
		ids.map((each) => linkedAs(board, each)),
		by,
	);
}
const MORE = " and more";
/** What is kept of a first note's name, so that a number has room after all of it. */
const NAMED_MAX = NAME_MAX - `${MORE} 99`.length;

/** Where a new group stands and how large it is: where the first note stood, and as narrow as that where there is no room. */
function sized(
	board: Board,
	{ sector, ...from }: Point & Size & { readonly sector: string },
	wide: Size,
	at: Place | undefined,
): Point & Size {
	if (at !== undefined) {
		return { ...spotAt(board, sector, wide, at), ...wide };
	}
	const there = { x: from.x, y: from.y };
	return isRoomFor(board, sector, { ...there, ...wide }, 0)
		? { ...there, ...wide }
		: { ...there, w: Math.max(NOTE.w, from.w), h: Math.max(HIGH, from.h) };
}

const movedTo = (board: Board, id: string, { x, y }: Point): Board => ({
	...board,
	pins: board.pins.map((pin) => (pin.id === id ? { ...pin, x, y } : pin)),
});

/** `board` with `notes` on cards of their own: the first at `at`, else beside the group each was in. */
export function takenOut(board: Board, ids: readonly string[], at?: Place): Board {
	const notes = notesThere(board, ids).filter(({ id }) => groupWith(board, id) !== undefined);
	let next = board;
	let last: Pin | undefined;
	for (const pin of notes) {
		const near = last ?? sure(groupWith(board, pin.id));
		const isFirst = last === undefined && at !== undefined;
		const spot = isFirst ? spotAt(next, pin.sector, pin, at) : freeSpot(next, pin.sector, pin, near);
		last = { ...pin, ...spot };
		const others = leaving(next.groups, [pin.id]);
		next = movedTo({ ...next, groups: others }, pin.id, spot);
	}
	return next;
}

/** `board` without group `id`: its notes stay, the first where the group was and the others beside it. */
export function ungrouped(board: Board, id: string): Board {
	const group = groupThere(board, id);
	const there = { x: group.x, y: group.y };
	let next: Board = { ...board, groups: board.groups.filter((each) => each !== group) };
	for (const [nth, pin] of notesThere(board, group.notes).entries()) {
		// Those that have no place yet are in nobody's way.
		const waiting = group.notes.slice(nth);
		const others = { ...next, pins: next.pins.filter((each) => !waiting.includes(each.id)) };
		const near = { ...there, w: pin.w, h: pin.h };
		next = movedTo(next, pin.id, nth === 0 ? there : freeSpot(others, pin.sector, pin, near));
	}
	return next;
}

/**
 * `board` with its groups whole: none holds a note that isn't there, and one with a single note left is none. That note
 * stands where the group did.
 */
export function wholeGroups(board: Board): Board {
	const where = new Map(board.pins.map(({ id, sector }) => [id, sector]));
	const groups = board.groups.map((group) => {
		const notes = group.notes.filter((id) => where.get(id) === group.sector);
		return notes.length === group.notes.length ? group : { ...group, notes };
	});
	const over = groups.filter(({ notes }) => notes.length < GROUP_LEAST);
	const kept = groups.filter((group) => !over.includes(group));
	const ends = new Set<string>([...board.agents, ...board.cells, ...board.pins, ...kept].map(({ id }) => id));
	const isLinked = ({ a, b }: Link) => ends.has(a) && ends.has(b);
	const isWhole = groups.every((group, at) => group === board.groups[at]) && over.length === 0;
	if (isWhole && board.links.every(isLinked)) {
		return board;
	}
	const left = new Map(over.flatMap(({ notes: [id], x, y }) => (id === undefined ? [] : [[id, { x, y }]])));
	return {
		...board,
		groups: kept,
		pins: board.pins.map((pin) => ({ ...pin, ...left.get(pin.id) })),
		links: board.links.filter(isLinked),
		severed: board.severed.filter(isLinked),
	};
}

/** Which agents but operators, who see all, see note `pin`. */
function seersOf(board: Board, pin: Pin, globals: readonly ThingId[]) {
	const [as] = pinsOf([pin], globals);
	const everyone = as === undefined || scopeIn(board, as) !== "linked";
	const agents = board.agents.filter(({ operator }) => !operator);
	return {
		everyone,
		names: agents.filter(({ id }) => everyone || pinJoined(board, pin.id, id)).map(({ name }) => name),
	};
}

/** Whose sight of which notes `now` changes of what it was `before`. */
export const seenAnew = (before: Board, now: Board, globals: readonly ThingId[]): SeenAnew[] =>
	now.pins.flatMap((pin) => {
		const was = before.pins.find(({ id }) => id === pin.id);
		if (was === undefined || linkedAs(before, pin.id) === linkedAs(now, pin.id)) {
			return [];
		}
		const [old, next] = [seersOf(before, was, globals), seersOf(now, pin, globals)];
		const more = next.names.filter((name) => !old.names.includes(name));
		const fewer = old.names.filter((name) => !next.names.includes(name));
		const everyone = next.everyone && !old.everyone;
		return more.length + fewer.length === 0 && !everyone ? [] : [{ note: pin.name, everyone, more, fewer }];
	});

/** What makes the groups of `from` those of `to`: only what is another way there, so that all else stays as it is by then. */
export function groupingTo(from: Board, to: Board): Grouping {
	const groups = to.groups.filter((group) => JSON.stringify(group) !== JSON.stringify(groupOf(from, group.id)));
	const isOf = (board: Board, { a, b }: Link) => board.groups.some(({ id }) => id === a || id === b);
	const only = (one: Board, other: Board) =>
		one.links.filter((link) => isOf(one, link) && !other.links.some(({ a, b }) => sameLink(link, a, b)));
	return {
		groups,
		gone: from.groups.flatMap(({ id }) => (groupOf(to, id) === undefined ? [id] : [])),
		spots: to.pins.flatMap(({ id, x, y }) => {
			const was = from.pins.find((pin) => pin.id === id);
			return was === undefined || (was.x === x && was.y === y) ? [] : [{ id, x, y }];
		}),
		links: only(to, from),
		cut: only(from, to),
	};
}

/** `board` with its groups as `grouping` says, as far as what is in them is there still. */
export function regrouped(board: Board, { groups, gone, spots, links, cut }: Grouping): Board {
	const back = groups.filter(({ sector }) => board.sectors.some(({ id }) => id === sector));
	const others = leaving(
		board.groups.filter(({ id }) => !(gone.includes(id) || back.some((group) => group.id === id))),
		back.flatMap(({ notes }) => notes),
	);
	const at = new Map(spots.map(({ id, x, y }) => [id, { x, y }]));
	const next = {
		...board,
		groups: [...others, ...back],
		links: board.links.filter((link) => !cut.some(({ a, b }) => sameLink(link, a, b))),
		pins: board.pins.map((pin) => ({ ...pin, ...at.get(pin.id) })),
	};
	return links.reduce((now, { a, b }) => withLink(now, a, b, "person"), next);
}

/** `board` with notes and groups in sector `to`, a group with all in it; a note that leaves its group is out of it. */
export function notesMoved(board: Board, ids: readonly string[], to: string): Board {
	const groups = board.groups.filter(({ id, sector }) => ids.includes(id) && sector !== to);
	const along = new Map(groups.flatMap(({ notes }) => notes.map((id) => [id, to] as const)));
	let next: Board = {
		...board,
		groups: board.groups.filter((group) => !groups.includes(group)),
		pins: board.pins.map((pin) => (along.has(pin.id) ? { ...pin, sector: to } : pin)),
	};
	// None of them stands in the way of another, or of where the group goes.
	const pins = next.pins.filter((pin) => !along.has(pin.id));
	for (const group of groups) {
		const spot = freeSpot({ ...next, pins }, to, group);
		next = { ...next, groups: [...next.groups, { ...group, ...spot, sector: to }] };
	}
	for (const pin of next.pins.filter(({ id, sector }) => ids.includes(id) && sector !== to)) {
		if (next.pins.some((each) => each.thing === pin.thing && each.sector === to)) {
			throw invalid("args", `kurowire: ${pin.name} is in that sector already`);
		}
		const spot = freeSpot(next, to, pin);
		next = {
			...next,
			groups: leaving(next.groups, [pin.id]),
			pins: next.pins.map((each) => (each.id === pin.id ? { ...pin, ...spot, sector: to } : each)),
		};
	}
	return next;
}

/** `board` with notes and groups tinted as `of` says; `null`: not at all. */
export function tinted(board: Board, of: readonly { readonly id: string; readonly tint: Tint | null }[]): Board {
	const wanted = new Map(of.map(({ id, tint }) => [id, tint]));
	const put = <T extends { readonly id: string; readonly tint?: Tint }>(one: T): T => {
		const tint = wanted.get(one.id);
		if (tint === undefined) {
			return one;
		}
		const { tint: _was, ...plain } = one;
		return (tint === null ? plain : { ...plain, tint }) as T;
	};
	return { ...board, pins: board.pins.map(put), groups: board.groups.map(put) };
}
