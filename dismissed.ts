// Who was taken off a grid and archived, each with its card and uplinks as they were then: what an operator brings back
// an agent from. It only names who; the rest is the server's own record.

import {
	arr,
	EpochMs,
	epochNow,
	eq,
	json,
	method,
	obj,
	queries,
	query,
	SessionId,
	type Static,
	ThingId,
} from "@earendil-works/pi-roam/v1";
import { agentOf, type Board, type OnGrid } from "./board.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost, Root } from "./root.ts";
import { Agent, Link } from "./shapes.ts";

/** `severed`: the uplinks of it that a person cut; an operator doesn't get past that by dismissing it. */
const Card = obj({ agent: Agent, links: arr(Link), severed: arr(Link) });
const Dismissed = obj({ at: EpochMs, card: Card });
export type Dismissed = Static<typeof Dismissed>;

const Cards = kurowirePlugin.table("dismissed", {
	version: 1,
	columns: { grid: ThingId, session: SessionId, at: EpochMs, card: json(Card, { version: 1 }) },
	key: ["grid", "session"],
	indexes: { by_grid: ["grid", "at"] },
});

const DismissedStore = kurowirePlugin.local("dismissed", {
	version: 1,
	params: {},
	members: {
		cards: queries(Dismissed, { of: obj({ grid: ThingId }) }),
		keep: method(obj({ grid: ThingId, at: EpochMs, cards: arr(Card) })),
		forget: method(obj({ grid: ThingId, sessions: arr(SessionId) })),
		drop: method(obj({ grid: ThingId })),
	},
});

export function serveDismissed(host: PluginHost): void {
	host.serve(DismissedStore, (_params, self) => {
		const cards = self.table(Cards);
		return {
			cards: self.queries(
				cards,
				{ map: ({ at, card }) => ({ at, card }), reads: ["at", "card"] },
				{
					of: ({ grid }: { grid: ThingId }) =>
						query(Cards)
							.where((row) => eq(row.grid, grid))
							.orderBy((row) => row.at, "desc"),
				},
			),
			keep: ({ grid, at, cards: all }, ctx) =>
				self.tx(async (tx) => {
					for (const card of all) {
						tx.put(cards, { grid, session: card.agent.id, at, card });
					}
					return null;
				}, ctx),
			forget: ({ grid, sessions }, ctx) =>
				self.tx(async (tx) => {
					for (const session of sessions) {
						tx.delete(cards, { grid, session });
					}
					return null;
				}, ctx),
			drop: ({ grid }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(cards, (row) => eq(row.grid, grid));
					return null;
				}, ctx),
		};
	});
}

/** How many are listed, the latest first. */
const LISTED = 100;

/** Who can be brought back to grid `grid`, which is `board` now, the latest first. */
export async function dismissedFrom(grid: ThingId, board: Pick<OnGrid, "agents">, root: Root): Promise<Dismissed[]> {
	const { items } = await (await root.get(DismissedStore, {})).cards.of.page({ grid }, LISTED, root);
	// A person may have put one back meanwhile.
	return items.filter(({ card }) => agentOf(board, card.agent.id) === undefined);
}

/** Keeps `agents` as they are on `board`, before they go. */
export async function keepCards(grid: ThingId, board: Board, agents: readonly Agent[], root: Root): Promise<void> {
	const cards = agents.map((agent) => {
		const ofIt = ({ a, b }: Link) => a === agent.id || b === agent.id;
		return { agent, links: board.links.filter(ofIt), severed: board.severed.filter(ofIt) };
	});
	await (await root.get(DismissedStore, {})).keep({ grid, at: epochNow(), cards }, root);
}

export const forgetCards = async (grid: ThingId, sessions: readonly SessionId[], root: Root) =>
	(await root.get(DismissedStore, {})).forget({ grid, sessions: [...sessions] }, root);

/** Forgets all of a grid that is deleted. */
export const dropCards = async (grid: ThingId, root: Root) => (await root.get(DismissedStore, {})).drop({ grid }, root);
