// Agents: made, put on a grid, moved, taken off and put back.

import {
	type Caller,
	callerKeyOf,
	forbidden,
	invalid,
	reportError,
	type SessionId,
	sessionOf,
	type ThingId,
	ThingsList,
	until,
	Workspace,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { makeWorkspace, Things } from "@earendil-works/pi-roam/v1/server";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { type Place, spotAt } from "../board/arranging.ts";
import { checkInCell, movedTo, withCells, withLink, without } from "../board/changes.ts";
import { regrouped } from "../board/groups.ts";
import { checkName, freeName, takenOn } from "../board/names.ts";
import { CARD, crewSpot, freeSpot } from "../board/spots.ts";
import { agentOf, type Board, cellOf, checkRoom, sectorOf } from "../board.ts";
import { GridKind } from "../contract.ts";
import { cardOf, forgetCards, keepCards } from "../dismissed.ts";
import { inTurn } from "../lists.ts";
import { projectAt } from "../machine.ts";
import type { Root } from "../root.ts";
import { type Agent, type Cell, CORE, type Group, type Link, type Pin, type Sector, type Sponsor } from "../shapes.ts";
import { boardOf, edit } from "../store.ts";
import { sure } from "../sure.ts";
import { VIEW_KIND } from "../view-card.ts";
import { problemOf, worded } from "../words.ts";
import { goneOf } from "./note-ends.ts";
import { checkFolder, expect, type Left, recall, settle, settleEach, stateOf } from "./settling.ts";
import { type Actor, actorKind, readySector, type Site } from "./site.ts";
import { endTasksOf } from "./turns.ts";
import { checkOnNoOther } from "./whereabouts.ts";

export interface NewAgent {
	readonly name: string;
	readonly role: string;
	readonly brief: string;
	readonly operator: boolean;
	readonly sector: string;
	readonly cell: string | null;
	readonly model: ModelChoice | undefined;
	readonly at: Place | undefined;
	readonly size: { readonly w: number; readonly h: number };
	readonly linkTo: readonly string[];
}

/** Makes agent `wanted`: a session of the project's, working in its sector's folder, and its card. */
export async function addAgent(site: Site, actor: Actor, wanted: NewAgent): Promise<Agent> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	checkName(board, wanted.name);
	checkInCell(wanted);
	if (actor.operator !== null) {
		checkRoom(board, 1);
	}
	const sector = readySector(board, wanted.sector);
	if (wanted.cell !== null && cellOf(board, wanted.cell)?.sector !== sector.id) {
		throw invalid("args", "kurowire: that cell isn't in this sector");
	}
	const session = await makeSession(site, actor, wanted, sector);
	const agent: Agent = {
		id: session,
		name: wanted.name,
		role: wanted.role,
		brief: wanted.brief,
		operator: wanted.operator,
		sector: sector.id,
		cell: wanted.cell,
		x: 0,
		y: 0,
		...wanted.size,
		spawner: actor.operator?.id ?? null,
		sponsor: wanted.operator ? actor.sponsor : null,
		fence: null,
	};
	try {
		await expect([session], grid, root);
		const after = await edit(grid, (now) => withAgent(now, agent, wanted, actor), root);
		await settle(session, root);
		return sure(agentOf(after, session));
	} catch (error) {
		// Its card couldn't be put on: no session nobody sees is left behind.
		await edit(grid, (now) => without(now, [session]), root).catch(() => undefined);
		await settleEach([session], root);
		await setAway(place, session, true, root).catch(() => undefined);
		throw error;
	}
}

/** A session of the project's for agent `wanted`, working in the folder of its sector. */
async function makeSession(site: Site, actor: Actor, wanted: NewAgent, sector: Sector): Promise<SessionId> {
	const { place, root } = site;
	await checkHolds(place, root);
	const project = sector.workdir === "" ? undefined : await projectAt(site, actor);
	const location =
		project === undefined
			? undefined
			: ({
					kind: "folder",
					location: { machine: project.machine, folder: sector.workdir as never },
				} as const);
	const { workspace } = await makeWorkspace(
		await root.get(Things, {}),
		SessionWorkspace,
		{
			workspace: place,
			name: wanted.name,
			input: {
				...(wanted.model === undefined ? {} : { model: wanted.model }),
				...(location === undefined ? {} : { location }),
			},
			by: actor.sponsor,
		},
		root,
	);
	return sessionOf(workspace);
}

/** Refuses to make sessions in a session: a grid could be made in one before 0.15, and is there still. */
async function checkHolds(place: WorkspaceId, root: Root): Promise<void> {
	if ((await root.get(Workspace, { workspace: place })).info.value.kind === SessionWorkspace.name) {
		throw invalid(
			"args",
			"kurowire: this grid is in a session, which holds no other sessions, so nobody can be on it. Make one in the project",
		);
	}
}

/** `now` with the card of `agent` and its uplinks. All that was checked before its session was made is checked again. */
function withAgent(now: Board, agent: Agent, wanted: NewAgent, actor: Actor): Board {
	checkName(now, wanted.name);
	// Several spawned at once each found room before the others were there.
	if (actor.operator !== null) {
		checkRoom(now, 1);
	}
	readySector(now, agent.sector);
	const added = { ...now, agents: [...now.agents, { ...agent, ...spotFor(now, wanted, actor.operator) }] };
	return wanted.linkTo.reduce((linked, other) => withLink(linked, agent.id, other, actorKind(actor)), added);
}

/** Where a new agent goes: where it was put, else by whoever spawned it, or whom a person gives it an uplink to. */
function spotFor(now: Board, { at, cell, linkTo, sector, size }: NewAgent, spawner: Agent | null) {
	// In a cell it is a row: it gets a place of its own when it leaves.
	const inside = cellOf(now, cell);
	if (inside !== undefined) {
		return { x: inside.x, y: inside.y };
	}
	if (at !== undefined) {
		return spotAt(now, sector, size, at);
	}
	const near = agentOf(now, spawner?.id ?? linkTo[0] ?? "");
	return near?.sector === sector && near.cell === null ? crewSpot(now, near, size) : freeSpot(now, sector, size);
}

/** Puts session `session` away with what it is, or brings it back. */
export async function setAway(place: WorkspaceId, session: SessionId, archived: boolean, root: Root): Promise<void> {
	const move = withTicks(await root.get(Workspace, { workspace: place }), "move");
	await move?.archiveWorkspace({ workspace: session, archived }, root);
}

export interface Adopted extends Pick<NewAgent, "name" | "role" | "brief" | "operator" | "sector" | "at"> {
	readonly session: SessionId;
}

/**
 * Refuses a session that can't be put on the grid, for all there is to know before: it may be asked before the session
 * moves to the grid's project, which changes who has access to it.
 */
export async function checkCanAdopt(
	site: Site,
	actor: Actor,
	{ session, sector }: Pick<Adopted, "session" | "sector">,
): Promise<void> {
	const { grid, place, root } = site;
	await checkHolds(place, root);
	await checkMayChange(session, actor.caller, root);
	const { board } = await boardOf(grid, root);
	if (agentOf(board, session) !== undefined) {
		throw onIt();
	}
	await checkOnNoOther([session], grid, actor.caller, root);
	const into = readySector(board, sector);
	await projectAt(site, actor);
	await checkFolder(place, into, root);
	const { info } = await root.get(Workspace, { workspace: session });
	const row = await gridIn(session, grid, root);
	if (row?.hidden === true || (row === undefined && info.value.present && !info.value.showsThings)) {
		throw invalid(
			"args",
			"kurowire: that session hides what comes from the places above it, a grid too. Its settings in Pi say so",
		);
	}
}

/** Grid `grid` as session `session` sees it; `undefined`: the session isn't in its project. */
async function gridIn(session: SessionId, grid: ThingId, root: Root) {
	const { list } = await root.get(ThingsList, { workspace: session, kind: GridKind.name, from: "" });
	return (await until(list, () => true, root)).rows.find((row) => row.thing === grid);
}

/** Puts a session that is in the project already on the grid, for a person who may change it; the name it got. */
export async function adopt(site: Site, actor: Actor, wanted: Adopted): Promise<string> {
	const { grid, root } = site;
	const { session, name, at, ...who } = wanted;
	await checkCanAdopt(site, actor, wanted);
	if ((await gridIn(session, grid, root)) === undefined) {
		throw invalid("args", "kurowire: that session isn't in this grid's project");
	}
	const sponsor = who.operator ? actor.sponsor : null;
	const agent = { ...who, id: session, cell: null, ...CARD, spawner: null, sponsor, fence: null };
	const after = await putOn(site, actor, [session], (now) => withAdopted(now, agent, name, at));
	const [refused] = await settled(site, [session]);
	if (refused !== undefined) {
		throw refused.error;
	}
	return sure(agentOf(after, session)).name;
}

/** Writes the cards of `sessions` on the grid, by `change`; refused, it says where one is that another call put on a grid first. */
export async function putOn(
	{ grid, root }: Site,
	actor: Actor,
	sessions: readonly SessionId[],
	change: (now: Board) => Board,
): Promise<Board> {
	await expect(sessions, grid, root);
	try {
		return await edit(grid, change, root);
	} catch (error) {
		await settleEach(sessions, root);
		await checkOnNoOther(sessions, grid, actor.caller, root);
		throw error;
	}
}

interface Unsettled {
	readonly id: SessionId;
	readonly error: unknown;
}

/** Settles agents `ids`, on the grid: those that can't be, and why. */
async function unsettledOf(ids: readonly SessionId[], root: Root): Promise<Unsettled[]> {
	const refused: Unsettled[] = [];
	await inTurn(ids, (id) => settle(id, root).catch((error) => refused.push({ id, error })));
	return refused;
}

/**
 * Settles agents `ids`, who were just put on. Those that can't be are off again, and answered: told that they work in one
 * folder, they would work in another.
 */
export async function settled({ grid, root }: Site, ids: readonly SessionId[]): Promise<Unsettled[]> {
	const refused = await unsettledOf(ids, root);
	if (refused.length > 0) {
		const off = refused.map(({ id }) => id);
		await edit(grid, (now) => without(now, off), root);
		await settleEach(off, root);
	}
	return refused;
}

/** `now` with `agent`, whose session was there before, called `name` or as near to it as is free. */
function withAdopted(now: Board, agent: Omit<Agent, "name" | "x" | "y">, name: string, at: NewAgent["at"]): Board {
	if (agentOf(now, agent.id) !== undefined) {
		throw onIt();
	}
	readySector(now, agent.sector);
	const spot = at === undefined ? freeSpot(now, agent.sector, CARD) : spotAt(now, agent.sector, CARD, at);
	return { ...now, agents: [...now.agents, { ...agent, name: freeName(takenOn(now), name), ...spot }] };
}

const onIt = () => invalid("args", "kurowire: that session is on the grid already");

/** Refuses a person who may not change session `session` itself (Editor there): the grid acts for them, not past them. */
async function checkMayChange(session: SessionId, caller: Caller | Sponsor, root: Root): Promise<void> {
	const things = await root.get(Things, {});
	const answer = await things.answerOf({ workspace: session, thing: session, callerKey: callerKeyOf(caller) }, root);
	if (answer?.ticks.includes("rename") !== true) {
		throw notYours();
	}
}

const notYours = () => forbidden("kurowire: that session isn't yours to change");

/** Refuses who may not bring a session of `place` back from Pi's archive. */
async function checkMayRestore(place: WorkspaceId, caller: Caller, root: Root): Promise<void> {
	const things = await root.get(Things, {});
	const answer = await things.answerOf({ workspace: place, thing: place, callerKey: callerKeyOf(caller) }, root);
	if (answer?.ticks.includes("move") !== true) {
		throw notYours();
	}
}

/** Moves agents to sector `to`: their sessions work in its folder from their next step. */
export async function moveAgents(site: Site, actor: Actor, ids: readonly SessionId[], to: string): Promise<void> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	const sector = readySector(board, to);
	const moving = ids.filter((id) => (agentOf(board, id)?.sector ?? to) !== to);
	if (moving.length === 0) {
		return;
	}
	await projectAt(site, actor);
	await checkFolder(place, sector, root);
	await edit(
		grid,
		(now) => {
			readySector(now, to);
			return movedTo(now, moving, to);
		},
		root,
	);
	const refused = await unsettledOf(moving, root);
	if (refused.length > 0) {
		// Their cards go back too: they work where they did.
		await edit(
			grid,
			(now) =>
				refused.reduce((on, { id }) => {
					const from = agentOf(board, id)?.sector;
					return from === undefined || sectorOf(on, from) === undefined ? on : movedTo(on, [id], from);
				}, now),
			root,
		);
		throw refused[0]?.error;
	}
}

/**
 * Takes `ids` off the grid; `archive`: their sessions put away. `by`: the operator that did, which may bring them back.
 * Those that work in another folder now. Each is settled before it is put away: with one in the archive nothing can be
 * done.
 */
export async function remove(
	site: Site,
	ids: readonly string[],
	archive: boolean,
	by: Agent | null = null,
): Promise<Left[]> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	const agents = board.agents.filter((agent) => ids.includes(agent.id));
	await recall(site, agents, board.sectors, root);
	await edit(grid, (now) => without(now, ids), root);
	// Whoever goes now goes as it is now.
	await forgetCards(
		agents.map(({ id }) => id),
		root,
	);
	if (archive) {
		// Put away while it works, it would go on unseen.
		await inTurn(agents, (agent) => stop(agent.id, root).catch(() => false));
	}
	const left = await settleEach(
		agents.map(({ id }) => id),
		root,
	);
	await inTurn(agents, ({ id }) =>
		endTasksOf(id, root).catch((error) => reportError("kurowire: ending the tasks of who left a grid", error, root)),
	);
	if (archive) {
		await inTurn(agents, (agent) =>
			setAway(place, agent.id, true, root).catch((error) =>
				reportError("kurowire: archiving a session", error, root),
			),
		);
		if (by !== null) {
			await keepCards(
				grid,
				agents.map((agent) => cardOf(board, agent, by.id)),
				root,
			);
		}
	}
	return left;
}

/** What a removal took off a grid. */
export interface Removed {
	readonly agents: readonly Agent[];
	readonly pins: readonly Pin[];
	/** Groups that went with their notes, or lost some. */
	readonly groups?: readonly Group[] | undefined;
	readonly links: readonly Link[];
	/** Cells dissolved, each with who was in it and is on the grid still. */
	readonly cells?: readonly { readonly cell: Cell; readonly members: readonly string[] }[] | undefined;
}

/** An agent that isn't put back, by the name it had on the grid, and why. */
export interface Refused {
	readonly name: string;
	readonly why: string;
}

/**
 * Puts back what a removal took, for the person who took it: whom it can. Those it can't are answered, each as it was: on
 * another grid by now, in another project, or not this person's to change. Refused where nothing comes back.
 */
export async function putBack(site: Site, actor: Actor, removed: Removed): Promise<Refused[]> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	const wanted = removed.agents.filter(({ id }) => agentOf(board, id) === undefined);
	const refused: Refused[] = [];
	const refuse = ({ name }: Agent, error: unknown) => refused.push({ name, why: worded(problemOf(error)) });
	const back: Agent[] = [];
	const awayOnes = new Set<SessionId>();
	await checkFolders(site, actor, board, wanted);
	await inTurn(wanted, async (agent) => {
		try {
			if (await fetched(site, actor, agent.id)) {
				awayOnes.add(agent.id);
			}
			// What the page says of itself counts for nothing: whom it is an operator for is this person.
			back.push({ ...agent, fence: null, sponsor: agent.operator ? actor.sponsor : null });
		} catch (error) {
			refuse(agent, error);
		}
	});
	const putAway = (those: readonly SessionId[]) =>
		inTurn(
			those.filter((id) => awayOnes.has(id)),
			(id) => setAway(place, id, true, root).catch(() => undefined),
		);
	const gone = await goneOf(removed.pins, root);
	const pins = removed.pins
		.filter((pin) => !gone.includes(pin))
		.map((pin) => (pin.kind === VIEW_KIND ? { ...pin, name: "View" } : pin));
	const ids = back.map(({ id }) => id);
	try {
		await putOn(site, actor, ids, (now) => restored(now, { ...removed, pins, agents: back }));
	} catch (error) {
		await putAway(ids);
		throw error;
	}
	const unsettled = await settled(site, ids);
	// Whoever had dismissed them: a person has them back.
	await forgetCards(ids, root);
	await putAway(unsettled.map(({ id }) => id));
	for (const { id, error } of unsettled) {
		refuse(sure(back.find((agent) => agent.id === id)), error);
	}
	for (const { name } of gone) {
		refused.push({ name, why: "It was deleted" });
	}
	const { cells = [] } = removed;
	if (refused.length > 0 && refused.length === wanted.length + gone.length && pins.length + cells.length === 0) {
		throw invalid("args", `kurowire: ${[...new Set(refused.map(({ why }) => why))].join(". ")}`);
	}
	return refused;
}

/** Refuses where the folders `agents` come back to can't be worked in, for `actor`. */
export async function checkFolders(site: Site, actor: Actor, board: Board, agents: readonly Agent[]): Promise<void> {
	const { place, root } = site;
	if (agents.length > 0) {
		await projectAt(site, actor);
		await inTurn(new Set(agents.map(({ sector }) => backIn(board, sector))), (sector) =>
			checkFolder(place, sure(sectorOf(board, sector)), root),
		);
	}
}

/**
 * Has session `session` ready to come back on the grid: there, if it was archived, which is answered. Refused where that
 * can't be, and then all is as it was. Whoever may not change it learns nothing of it.
 */
export async function fetched(site: Site, actor: Actor, session: SessionId): Promise<boolean> {
	const { grid, place, root } = site;
	const state = await stateOf(session, root);
	if (state === "gone") {
		throw invalid("args", "kurowire: its session was deleted for good");
	}
	const wasAway = state === "archived";
	if (wasAway) {
		await checkMayRestore(place, actor.caller, root);
		await checkOnNoOther([session], grid, actor.caller, root);
		await setAway(place, session, false, root).catch(() => {
			throw notYours();
		});
	}
	try {
		await checkMayChange(session, actor.caller, root);
		await checkOnNoOther([session], grid, actor.caller, root);
		if ((await gridIn(session, grid, root)) === undefined) {
			throw invalid("args", "kurowire: its session isn't in this grid's project any more");
		}
		return wasAway;
	} catch (error) {
		if (wasAway) {
			await setAway(place, session, true, root).catch(() => undefined);
		}
		throw error;
	}
}

/** `board` with what was removed, as far as there is a place for it still. */
export function restored(board: Board, { agents, pins, groups = [], links, cells = [] }: Removed): Board {
	const now = withCellsBack(board, cells);
	const sector = (id: string) => backIn(now, id);
	const back = agents
		.filter((agent) => agentOf(now, agent.id) === undefined)
		.reduce((next, agent) => withAgentBack(next, { ...agent, sector: sector(agent.sector) }), now);
	const notes = pins
		.filter((pin) => !now.pins.some((each) => each.id === pin.id))
		.map((pin) => ({ ...pin, sector: sector(pin.sector) }));
	const all = { ...back, pins: [...back.pins, ...notes] };
	const together = groups.map((group) => ({ ...group, sector: sector(group.sector) }));
	return regrouped(all, { groups: together, gone: [], spots: [], links: [...links], cut: [] });
}

/** `now` with `agent` in the cell it was in, if that is in its sector still; else on a card of its own. */
function withAgentBack(now: Board, agent: Agent): Board {
	const cell = agent.operator ? undefined : cellOf(now, agent.cell);
	const inside = cell?.sector === agent.sector;
	// In its cell it had no place of its own.
	const spot = agent.cell === null || inside ? {} : freeSpot(now, agent.sector, agent, agent);
	const one = { ...agent, ...spot, name: freeName(takenOn(now), agent.name), cell: inside ? agent.cell : null };
	return { ...now, agents: [...now.agents, one] };
}

/** The sector one comes back to that was in sector `id`. */
export const backIn = (board: Board, id: string): string => (sectorOf(board, id)?.state === "ready" ? id : CORE);

/** `board` with those of `cells` that are gone and whose sector is still open, and who was in them. */
function withCellsBack(board: Board, cells: NonNullable<Removed["cells"]>): Board {
	const missing = cells.filter(
		({ cell }) => cellOf(board, cell.id) === undefined && sectorOf(board, cell.sector)?.state === "ready",
	);
	return {
		...withCells(
			board,
			missing.map(({ cell }) => cell),
		),
		agents: board.agents.map((agent) => {
			const into = missing.find(({ cell, members }) => members.includes(agent.id) && cell.sector === agent.sector);
			return into === undefined || agent.operator ? agent : { ...agent, cell: into.cell.id };
		}),
	};
}

export async function stop(session: SessionId, root: Root): Promise<boolean> {
	return (await (await root.get(SessionControl, { session })).stop({}, root)).stopped;
}
