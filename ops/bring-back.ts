// Agents an operator dismissed, back on the grid.

import { invalid, type SessionId } from "@earendil-works/pi-roam/v1";
import { withLink, without } from "../board/changes.ts";
import { agentOf, type Board, checkRoom } from "../board.ts";
import { type Card, forgetCards, keepCards } from "../dismissed.ts";
import { inTurn } from "../lists.ts";
import type { Agent } from "../shapes.ts";
import { boardOf, edit } from "../store.ts";
import { sure } from "../sure.ts";
import { backIn, checkFolders, fetched, putOn, restored, setAway, settled } from "./agents.ts";
import { settleEach } from "./settling.ts";
import { type Actor, readySector, type Site } from "./site.ts";

/**
 * Brings back agents an operator dismissed, from the server's own record of them (`dismissed.ts`): as they were, but that
 * an operator among them acts for the person of the one that brings it back. One whose sector is closed comes to Core.
 * All of them come, or none.
 */
export async function bringBack(site: Site, actor: Actor, cards: readonly Card[]): Promise<Agent[]> {
	const { grid, place, root } = site;
	const { board } = await boardOf(grid, root);
	checkRoom(board, cards.length);
	const agents = cards.map(({ agent }) => ({
		...agent,
		fence: null,
		sector: backIn(board, agent.sector),
		sponsor: agent.operator ? actor.sponsor : null,
	}));
	await checkFolders(site, actor, board, agents);
	// It gets back what the person it works for could.
	const asPerson = { ...actor, caller: actor.sponsor };
	const ids: SessionId[] = [];
	let after: Board;
	try {
		await inTurn(agents, async ({ id, name }) => {
			// One a person has brought back meanwhile isn't ours to put away again, should another one fail.
			if (!(await fetched(site, asPerson, id))) {
				throw invalid("args", `kurowire: a person has ${name} back already`);
			}
			ids.push(id);
		});
		after = await putOn(site, asPerson, ids, (now) => withBack(now, agents, cards));
		const [unsettled] = await settled(site, ids);
		if (unsettled !== undefined) {
			throw unsettled.error;
		}
	} catch (error) {
		await edit(grid, (now) => without(now, ids), root);
		await settleEach(ids, root);
		await inTurn(ids, (id) => setAway(place, id, true, root));
		await keepCards(
			grid,
			cards.filter(({ agent }) => ids.includes(agent.id)),
			root,
		);
		throw error;
	}
	await forgetCards(ids, root);
	return ids.map((id) => sure(agentOf(after, id)));
}

/** `now` with `agents` and the uplinks on their `cards`. */
function withBack(now: Board, agents: readonly Agent[], cards: readonly Card[]): Board {
	checkRoom(now, agents.length);
	for (const { sector } of agents) {
		readySector(now, sector);
	}
	const severed = [...now.severed, ...cards.flatMap((card) => card.severed)];
	const there = restored({ ...now, severed }, { agents, pins: [], links: [] });
	return cards.flatMap(({ links }) => links).reduce((next, { a, b }) => withLink(next, a, b, "operator"), there);
}
