// What a session is given as it comes to a grid, and gets back as it leaves: its own messaging to other sessions is closed
// there, so uplinks are the one way, and it works in its sector's folder. Off the grid it works where it did before, and
// one that was made there in the project's folder: a sector's own folder goes when the sector is closed.

import {
	idOf,
	reportError,
	type SessionId,
	type ThingId,
	ThingsList,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { A2A_SWITCHES, MessagesKind } from "@earendil-works/pi-roam/v1/agent-to-agent";
import { type Location, MANAGE } from "@earendil-works/pi-roam/v1/harness";
import { makeThing, Things } from "@earendil-works/pi-roam/v1/server";
import { nearestDefaults } from "@earendil-works/pi-roam/v1/server/sessions";
import { AgentKind } from "@earendil-works/pi-roam/v1/sessions";
import { agentOf, sectorOf } from "../board.ts";
import { HomeStore } from "../homes.ts";
import { inTurn } from "../lists.ts";
import { projectAt } from "../machine.ts";
import type { Root } from "../root.ts";
import type { Agent, Sector, Sponsor } from "../shapes.ts";
import { edit, KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import type { Actor, Site } from "./site.ts";

const FENCE = "Kurowire uplinks only";

/**
 * Closes session `session`'s own messaging to other sessions, so uplinks are the one way: the thing that does; `null`
 * where its session has one of its own already.
 */
export async function fenced(session: SessionId, by: Sponsor, root: Root): Promise<ThingId | null> {
	try {
		const { thing } = await makeThing(
			await root.get(Things, {}),
			MessagesKind,
			{ workspace: session, name: FENCE, input: { disabled: [...A2A_SWITCHES, MANAGE] }, by },
			root,
		);
		return thing;
	} catch {
		return fenceOf(session, root);
	}
}

/** The thing that closes it, where it is one of ours. */
async function fenceOf(session: SessionId, root: Root): Promise<ThingId | null> {
	const { list } = await root.get(ThingsList, { workspace: session, kind: MessagesKind.name, from: "here" });
	const { rows } = await until(list, () => true, root);
	return rows.find(({ name }) => name === FENCE)?.thing ?? null;
}

/** Opens a session's own messaging again, as it was before it was on the grid. */
async function unfence({ id, fence }: Agent, root: Root): Promise<void> {
	const things = await root.get(Things, {});
	await inTurn(new Set([fence, await fenceOf(id, root)]), async (thing) => {
		if (thing !== null) {
			await things.remove({ thing }, root).catch(() => undefined);
		}
	});
}

/** Closes the messaging of agents `ids`, who are on the grid now, and has them work in their sectors' folders. */
export async function settleIn(site: Site, actor: Actor, ids: readonly SessionId[]): Promise<void> {
	const { grid, root } = site;
	const homes = await root.get(HomeStore, {});
	// Their machine may not be this person's to use.
	await projectAt(site, actor);
	await inTurn(ids, async (id) => {
		const fence = await fenced(id, actor.sponsor, root);
		const fencing = (agent: Agent) => (agent.id === id ? { ...agent, fence } : agent);
		const board = await edit(grid, (now) => ({ ...now, agents: now.agents.map(fencing) }), root);
		const folder = await folderOf(site.place, sectorOf(board, agentOf(board, id)?.sector ?? ""), root);
		const home = await placeOf(id, root);
		if (folder !== undefined && !isSame(home, folder)) {
			// The project's own folder is where one goes anyway.
			if (home !== null && !isSame(home, sure(await folderOf(site.place, undefined, root)))) {
				await homes.keep({ session: id, grid, home }, root);
			}
			await relocated(id, folder, root);
		}
	});
}

/** An agent off the grid, and the folder it works in from then on, where that is another. */
export interface Left {
	readonly id: SessionId;
	readonly folder: string;
}

/**
 * Has `agents`, who left the grid, work where they did before they came, or else in the project's folder. One whose
 * folder a person chose meanwhile stays there, and so does one that is on another grid still.
 */
export async function moveOut(site: Site, agents: readonly Agent[], sectors: readonly Sector[]): Promise<Left[]> {
	const { grid, place, root } = site;
	const homes = await root.get(HomeStore, {});
	const left: Left[] = [];
	const movedOut = async ({ id, sector }: Agent) => {
		const { home } = await homes.take({ session: id, grid }, root);
		const own = sectors.find((each) => each.id === sector);
		const [now, was] = [await placeOf(id, root), await folderOf(place, own, root)];
		const project = await folderOf(place, undefined, root);
		if (was === undefined || !isSame(now, was)) {
			return;
		}
		// Where it was may be gone, or its machine out of reach.
		const to = (await tried(id, now, home, root)) ?? (await tried(id, now, project, root));
		if (to !== undefined) {
			left.push({ id, folder: to.folder });
		}
	};
	// A session that is archived already, or gone, works nowhere.
	await inTurn(await onNone(agents, site), (agent) => movedOut(agent).catch(() => undefined));
	return left;
}

/** Opens the messaging of `agents`, who left the grid, but of those on another still. */
export const openAgain = async (site: Pick<Site, "grid" | "root">, agents: readonly Agent[]): Promise<void> =>
	// One that is archived already can't be asked.
	inTurn(await onNone(agents, site), (agent) => unfence(agent, site.root).catch(() => undefined));

/** Those of `agents` on no other grid: before 0.15 one could be on two. */
async function onNone(agents: readonly Agent[], { grid, root }: Pick<Site, "grid" | "root">): Promise<Agent[]> {
	const store = await root.get(KurowireStore, {});
	const others = await store.whereAre({ sessions: agents.map(({ id }) => id), but: grid }, root);
	return agents.filter(({ id }) => !others.some(({ session }) => session === id));
}

/** Has session `session`, which works in `now`, work in `to` where that is another folder: `to` where it could be done. */
async function tried(session: SessionId, now: Location | null, to: Location | null | undefined, root: Root) {
	let done: Location | undefined;
	if (to && !isSame(now, to)) {
		try {
			await relocated(session, to, root);
			done = to;
		} catch (error) {
			reportError(`kurowire: a session off the grid can't work in ${to.folder}`, error, root);
		}
	}
	return done;
}

const isSame = (a: Location | null, b: Location) => a?.machine === b.machine && a.folder === b.folder;

/** Where the agents of `sector` work, or of a project without one; `undefined`: its sessions have no folder of their own. */
export async function folderOf(
	place: WorkspaceId,
	sector: Pick<Sector, "workdir"> | undefined,
	root: Root,
): Promise<Location | undefined> {
	const { location } = await nearestDefaults(place, root);
	if (location?.kind !== "folder") {
		return undefined;
	}
	const { machine, folder } = location.location;
	const workdir = sector?.workdir ?? "";
	return { machine, folder: workdir === "" ? folder : (workdir as Location["folder"]) };
}

/** A session's agent, which knows where it works. */
async function agentIn(session: SessionId, root: Root) {
	const { list } = await root.get(ThingsList, { workspace: session, kind: AgentKind.name, from: "" });
	const { rows } = await until(list, (now) => now.rows.length > 0, root);
	const own = rows.find((row) => row.from === null);
	return root.get(AgentKind.contract, { workspace: session, thing: sure(idOf(AgentKind, sure(own))) });
}

/** Where session `session` works now; `null`: nowhere. */
async function placeOf(session: SessionId, root: Root): Promise<Location | null> {
	const agent = await agentIn(session, root);
	await until(agent.main, (key) => key !== null, root);
	return until(agent.location, () => true, root);
}

/** Has session `session` work in `location` from its next step. */
export async function relocated(session: SessionId, location: Location, root: Root): Promise<void> {
	const agent = await agentIn(session, root);
	const main = await until(agent.main, (key) => key !== null, root);
	await withTicks(agent, "configure")?.moveLocation({ conversation: sure(main), location }, root);
}
