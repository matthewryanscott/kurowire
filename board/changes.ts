// What changes a grid: uplinks, cells, agents moved and taken off. Each answers the grid as it is then; the same one where
// nothing changes.

import { forbidden, invalid } from "@earendil-works/pi-roam/v1";
import { agentOf, type Board, cellOf, linkedAs, membersOf, sameLink, sectorOf } from "../board.ts";
import {
	type Agent,
	BRIEF_MAX,
	type Cell,
	CORE,
	type Link,
	type Report,
	type Sector,
	type Sponsor,
} from "../shapes.ts";
import { type Place, spotAt } from "./arranging.ts";
import { checkName, folded, freeName, recalled, takenOn } from "./names.ts";
import { planning, type Said } from "./plans.ts";
import { cellBox, crewSpot, freeSpot, isRoomFor } from "./spots.ts";

/** `board` with ends `a` and `b` linked; the same board when they are, or an end isn't there. */
export function withLink(board: Board, a: string, b: string, by: "person" | "operator"): Board {
	const isPin = (id: string) => [...board.pins, ...board.groups].some((note) => note.id === id);
	const there = (id: string) => agentOf(board, id) !== undefined || cellOf(board, id) !== undefined || isPin(id);
	if (a === b || !(there(a) && there(b))) {
		return board;
	}
	if (isPin(a) && isPin(b)) {
		return board;
	}
	if (by === "operator" && board.severed.some((pair) => sameLink(pair, a, b))) {
		throw forbidden("kurowire: a person cut that uplink; only a person restores it");
	}
	const severed = board.severed.filter((pair) => !sameLink(pair, a, b));
	// The first operator uplinked to a cell nobody leads leads it.
	const cells = board.cells.map((cell) => {
		if (cell.spawner !== null || (cell.id !== a && cell.id !== b)) {
			return cell;
		}
		const lead = agentOf(board, cell.id === a ? b : a);
		return lead?.operator === true ? { ...cell, spawner: lead.id } : cell;
	});
	const links = board.links.some((link) => sameLink(link, a, b)) ? board.links : [...board.links, { a, b }];
	return { ...board, cells, links, severed };
}

export function withoutLink(board: Board, a: string, b: string, by: "person" | "operator"): Board {
	const links = board.links.filter((link) => !sameLink(link, a, b));
	if (links.length === board.links.length) {
		return board;
	}
	const cells = board.cells.map((cell) =>
		cell.spawner !== null && sameLink({ a, b }, cell.id, cell.spawner) ? { ...cell, spawner: null } : cell,
	);
	return { ...board, cells, links, severed: by === "person" ? [...board.severed, { a, b }] : board.severed };
}

/** `board` with cell `id` led by operator `spawner` alone, `null`: by nobody. */
export function ledBy(board: Board, id: string, spawner: string | null, by: "person" | "operator"): Board {
	const was = cellOf(board, id)?.spawner ?? null;
	if (cellOf(board, id) === undefined || was === spawner) {
		return board;
	}
	if (spawner !== null && agentOf(board, spawner)?.operator !== true) {
		throw invalid("args", "kurowire: only an operator leads a cell");
	}
	const left = was === null ? board : withoutLink(board, was, id, by);
	return spawner === null ? left : withLink(left, spawner, id, by);
}

/** `board` without the agents and pins `ids`, their links and daemons; a cell left empty stays. */
export function without(board: Board, ids: readonly string[]): Board {
	const gone = new Set(ids);
	const agents = board.agents.filter((agent) => !gone.has(agent.id));
	const left = new Set([...agents.map(({ id }) => id as string), ...board.cells.map(({ id }) => id)]);
	const pins = board.pins.filter((pin) => !gone.has(pin.id));
	for (const { id } of [...pins, ...board.groups]) {
		left.add(id);
	}
	const kept = (link: Link) => left.has(link.a) && left.has(link.b);
	return {
		...board,
		agents,
		cells: board.cells.map((cell) =>
			cell.spawner !== null && gone.has(cell.spawner) ? { ...cell, spawner: null } : cell,
		),
		pins,
		links: board.links.filter(kept),
		severed: board.severed.filter(kept),
		daemons: board.daemons.filter((daemon) => left.has(daemon.to)),
	};
}

/** `board` without the cells `ids` and their links; who was in one is in none. */
export function withoutCells(board: Board, ids: readonly string[]): Board {
	if (!board.cells.some((cell) => ids.includes(cell.id))) {
		return board;
	}
	const kept = (link: Link) => !(ids.includes(link.a) || ids.includes(link.b));
	return {
		...board,
		agents: board.agents.map((agent) =>
			agent.cell !== null && ids.includes(agent.cell) ? { ...agent, cell: null } : agent,
		),
		cells: board.cells.filter((cell) => !ids.includes(cell.id)),
		links: board.links.filter(kept),
		severed: board.severed.filter(kept),
	};
}

/**
 * `after`, a change of `before`, with each agent where it belongs: one new in a cell where that is, as it has no place of
 * its own there; one that left its cell where it was put, else beside it.
 */
export function settled(before: Board, after: Board): Board {
	if (before.agents === after.agents) {
		return after;
	}
	let next = after;
	const put = (id: string, spot: { readonly x: number; readonly y: number }) => {
		next = {
			...next,
			agents: next.agents.map((each) => (each.id === id ? { ...each, x: spot.x, y: spot.y } : each)),
		};
	};
	for (const agent of after.agents) {
		const was = agentOf(before, agent.id);
		const into = cellOf(after, agent.cell);
		if (into !== undefined && was?.cell !== into.id) {
			put(agent.id, into);
		}
		const left = cellOf(before, was?.cell ?? null);
		if (was === undefined || left === undefined || agent.cell !== null || agent.sector !== was.sector) {
			continue;
		}
		if (agent.x !== was.x || agent.y !== was.y) {
			continue;
		}
		const others = { ...next, agents: next.agents.filter((each) => each.id !== agent.id) };
		put(agent.id, freeSpot(others, agent.sector, agent, cellBox(before, left)));
	}
	return next;
}

/** `board` with `cells` on it too, each by its name or, where that is taken, by one near it. */
export function withCells(board: Board, cells: readonly Cell[]): Board {
	const all = [...board.cells];
	for (const cell of cells) {
		all.push({ ...cell, name: freeName(takenOn({ agents: board.agents, cells: all }), cell.name) });
	}
	return { ...board, cells: all };
}

export type NewCell = Omit<Cell, "x" | "y"> & {
	readonly members: readonly string[];
	readonly notes: readonly string[];
	readonly at: Place | undefined;
};

/** `board` with a new cell: who is chosen in it, the operators among them linked to it, its notes too. */
export function withCell(board: Board, wanted: NewCell, by: "person" | "operator"): Board {
	const { members, notes, at, ...cell } = wanted;
	const chosen = board.agents.filter((agent) => members.includes(agent.id) && agent.sector === cell.sector);
	const [leads, joins] = [chosen.filter((agent) => agent.operator), chosen.filter((agent) => !agent.operator)];
	const spawner = agentOf(board, cell.spawner ?? "")?.id ?? leads[0]?.id ?? null;
	const made: Cell = { ...cell, spawner, x: 0, y: 0 };
	let next = withMembers(board, made, joins);
	for (const end of new Set([
		...(spawner === null ? [] : [spawner]),
		...leads.map(({ id }) => id),
		...notes.map((id) => linkedAs(board, id)),
	])) {
		next = withLink(next, end, cell.id, by);
	}
	const others = { ...next, cells: next.cells.filter((each) => each.id !== cell.id) };
	const spot = at === undefined ? spotFor(next, made, joins) : spotAt(others, cell.sector, cellBox(next, made), at);
	return { ...next, cells: next.cells.map((each) => (each.id === cell.id ? { ...each, ...spot } : each)) };
}

/** `board` with `cell`, and `joins` in it. A cell all of whose agents are in this one now was only regrouped: it goes. */
function withMembers(board: Board, cell: Cell, joins: readonly Agent[]): Board {
	const agents = board.agents.map((agent) => (joins.includes(agent) ? { ...agent, cell: cell.id } : agent));
	const kept = new Set(agents.map((agent) => agent.cell));
	const regrouped = joins.flatMap((agent) => (agent.cell !== null && !kept.has(agent.cell) ? [agent.cell] : []));
	return withoutCells({ ...board, agents, cells: [...board.cells, cell] }, regrouped);
}

/** Where a new cell of `board` goes: where who joins it stood, or near that; with nobody in it, by who leads it. */
function spotFor(board: Board, cell: Cell, joins: readonly Agent[]) {
	const size = cellBox(board, cell);
	const others = { ...board, cells: board.cells.filter((each) => each.id !== cell.id) };
	if (joins.length === 0) {
		const lead = agentOf(board, cell.spawner ?? "");
		return lead?.sector === cell.sector ? crewSpot(others, lead, size) : freeSpot(others, cell.sector, size);
	}
	const there = { ...size, x: Math.min(...joins.map(({ x }) => x)), y: Math.min(...joins.map(({ y }) => y)) };
	return isRoomFor(others, cell.sector, there)
		? { x: there.x, y: there.y }
		: freeSpot(others, cell.sector, size, there);
}

/** Refuses an operator in a cell: it leads one. */
export function checkInCell(agent: Pick<Agent, "name" | "operator" | "cell">): void {
	if (agent.operator && agent.cell !== null) {
		throw invalid(
			"args",
			`kurowire: ${agent.name} can't be an operator in a cell: nobody in one spawns agents. An operator leads a cell over an uplink to it`,
		);
	}
}

/** `board` with agents `ids` in sector `to`: a cell that moves whole stays one, others leave theirs. */
export function movedTo(board: Board, ids: readonly string[], to: string): Board {
	const whole = board.cells.filter((cell) => {
		const members = membersOf(board, cell.id);
		return cell.sector !== to && members.length > 0 && members.every((agent) => ids.includes(agent.id));
	});
	let next = board;
	for (const cell of whole) {
		const others = { ...next, cells: next.cells.filter((each) => each.id !== cell.id) };
		const spot = freeSpot(others, to, cellBox(next, cell));
		next = {
			...next,
			cells: next.cells.map((each) => (each.id === cell.id ? { ...each, ...spot, sector: to } : each)),
			agents: next.agents.map((agent) => (agent.cell === cell.id ? { ...agent, sector: to } : agent)),
		};
	}
	for (const id of ids) {
		const agent = agentOf(next, id);
		if (agent === undefined || agent.sector === to) {
			continue;
		}
		const others = { ...next, agents: next.agents.filter((each) => each.id !== id) };
		const spot = freeSpot(others, to, agent);
		next = { ...others, agents: [...others.agents, { ...agent, ...spot, sector: to, cell: null }] };
	}
	return next;
}

/** `board` with sector `id` as `change` says. One still being prepared may change: its branch has its name already. */
export function withSectorChanged(board: Board, id: string, change: Partial<Pick<Sector, "name" | "hue">>): Board {
	const sector = sectorOf(board, id);
	if (sector === undefined) {
		throw invalid("args", "kurowire: that sector is closed already");
	}
	if (sector.state === "closing") {
		throw invalid("args", `kurowire: ${sector.name} is being closed`);
	}
	const { name } = change;
	if (name !== undefined && id === CORE) {
		throw invalid("args", "kurowire: Core is the project itself; it keeps its name");
	}
	if (name !== undefined && board.sectors.some((each) => each.id !== id && folded(each.name) === folded(name))) {
		throw invalid("args", `kurowire: there is a sector named ${name} on this grid already; pick another name`);
	}
	return { ...board, sectors: board.sectors.map((each) => (each.id === id ? { ...each, ...change } : each)) };
}

/** What a person or an operator changes of an agent on the grid. */
export type AgentChange = Partial<Pick<Agent, "name" | "role" | "brief" | "operator" | "cell" | "x" | "y">>;

/** `board` with agent `id` as `change` says; `sponsor`: whom it is an operator for, if it becomes one. */
export function withChanged(board: Board, id: string, change: AgentChange, sponsor: Sponsor): Board {
	const agent = agentOf(board, id);
	if (agent === undefined) {
		throw invalid("args", "kurowire: that agent is not on the grid any more");
	}
	const { name, brief, cell = null } = change;
	if (name !== undefined) {
		checkName(board, name, id);
	}
	if (cell !== null && cellOf(board, cell)?.sector !== agent.sector) {
		throw invalid("args", "kurowire: that cell is in another sector");
	}
	const next: Agent = { ...agent, ...change };
	checkInCell({ ...next, name: agent.name });
	next.sponsor = next.operator ? (agent.sponsor ?? sponsor) : null;
	const agents = board.agents.map((each) => (each.id === id ? next : each));
	return {
		...board,
		sectors: signedAnew(board.sectors, agent.name, next.name),
		// A brief that came with the name says what it is to say.
		agents: agents.map((each) =>
			each.id === id && brief !== undefined ? each : toldAnew(each, agent.name, next.name),
		),
	};
}

/** `board` once `me` reported on its sector. What was counted stays until that work is through, or it is counted anew. */
export function withReport(
	board: Board,
	me: Agent,
	report: Report,
	{ count: counted, plan }: Pick<Said, "count" | "plan">,
): Board {
	const isThrough = report.state === "done" || report.state === "review";
	const told = ({ count: before, ...sector }: Sector): Sector => {
		const count = isThrough ? undefined : (counted ?? before);
		return { ...sector, report, ...(count === undefined ? {} : { count }) };
	};
	return {
		...board,
		agents: board.agents.map((agent) => (agent.id === me.id ? planning(agent, plan) : agent)),
		sectors: board.sectors.map((sector) => (sector.id === me.sector ? told(sector) : sector)),
	};
}

/** `board` once agent `id` has begun something else since it reported at `at`; the same one where it said more since. */
export function withOver(board: Board, id: string, at: number): Board {
	const name = agentOf(board, id)?.name;
	const sectors = board.sectors.map((sector) =>
		sector.report?.by === name && sector.report?.at === at
			? { ...sector, report: { ...sector.report, over: true } }
			: sector,
	);
	const agents = board.agents.map((agent) =>
		agent.id === id && agent.plan !== undefined && agent.plan.at <= at
			? { ...agent, plan: { ...agent.plan, over: true } }
			: agent,
	);
	return { ...board, agents, sectors };
}

/** Reports are signed by name: those of agent `from` go on under its new one. */
export const signedAnew = (sectors: readonly Sector[], from: string, by: string): Sector[] =>
	sectors.map((sector) =>
		sector.report?.by === from && from !== by ? { ...sector, report: { ...sector.report, by } } : sector,
	);

/** `agent`, which may be told of another one by its name in its brief, told of it as `to`. */
export function toldAnew(agent: Agent, from: string, to: string): Agent {
	const brief = recalled(agent.brief, from, to);
	return brief === agent.brief || brief.length > BRIEF_MAX ? agent : { ...agent, brief };
}
