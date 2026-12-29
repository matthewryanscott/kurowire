// Whom an operator took off a grid and archived, each with its card and uplinks as they were then: what it brings one back
// from. It only names who; the rest is the server's own record. A card holds as long as its session stays put away: what
// a person has brought back since is theirs.

import {
	and,
	arr,
	contribute,
	EpochMs,
	epochNow,
	eq,
	json,
	method,
	obj,
	queries,
	query,
	reportError,
	SessionId,
	type Static,
	sleep,
	ThingId,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "./as-server.ts";
import { planning } from "./board/plans.ts";
import type { Board } from "./board.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost, Root } from "./root.ts";
import { type Agent, AgentV1, Link } from "./shapes.ts";
import { whole } from "./store.ts";

/** `by`: the operator that did it. `severed`: the uplinks of it that a person cut; dismissing it doesn't get past that. */
const Card = obj({ by: SessionId, agent: AgentV1, links: arr(Link), severed: arr(Link) });
export type Card = Static<typeof Card>;
const Dismissed = obj({ at: EpochMs, card: Card });
export type Dismissed = Static<typeof Dismissed>;

const Cards = kurowirePlugin.table("dismissed", {
	version: 1,
	columns: { session: SessionId, grid: ThingId, by: SessionId, at: EpochMs, card: json(Card, { version: 1 }) },
	key: ["session"],
	indexes: { by_who: ["grid", "by", "at"] },
});

const DismissedStore = kurowirePlugin.local("dismissed", {
	version: 1,
	params: {},
	members: {
		cards: queries(Dismissed, { of: obj({ grid: ThingId, by: SessionId }), all: obj({}) }),
		keep: method(obj({ grid: ThingId, at: EpochMs, cards: arr(Card) })),
		forget: method(obj({ sessions: arr(SessionId) })),
		drop: method(obj({ grid: ThingId })),
	},
});

/** How often it is looked whether a session of a card is back. */
const LOOK_MS = 5000;

export function serveDismissed(host: PluginHost): void {
	host.serve(DismissedStore, (_params, self) => {
		const cards = self.table(Cards);
		return {
			cards: self.queries(
				cards,
				{ map: ({ at, card }) => ({ at, card }), reads: ["at", "card"] },
				{
					of: ({ grid, by }: { grid: ThingId; by: SessionId }) =>
						query(Cards)
							.where((row) => and(eq(row.grid, grid), eq(row.by, by)))
							.orderBy((row) => row.at, "desc"),
					all: (_none: Record<never, never>) => query(Cards).orderBy((row) => row.session, "asc"),
				},
			),
			keep: ({ grid, at, cards: all }, ctx) =>
				self.tx(async (tx) => {
					for (const card of all) {
						tx.put(cards, { session: card.agent.id, grid, by: card.by, at, card });
					}
					return null;
				}, ctx),
			forget: ({ sessions }, ctx) =>
				self.tx(async (tx) => {
					for (const session of sessions) {
						tx.delete(cards, { session });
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
	contribute(host, kurowirePlugin.id("dismissed-back"), (self) => {
		const runtime = self.registry(ServerRuntime);
		self.onLive(async (ctx) => {
			const isOver = () => ctx.abortSignal?.aborted === true;
			while (!isOver()) {
				// biome-ignore lint/performance/noAwaitInLoops: it is a clock.
				await sleep(LOOK_MS, ctx).catch(() => undefined);
				await runAsServer(runtime.value.host, forgetBack, ctx).catch((error) => {
					if (!isOver()) {
						reportError("kurowire: looking after who was dismissed", error, ctx);
					}
				});
			}
		});
	});
}

/** How many are read at a time, and how many an operator is told of, the latest first. */
const PAGE = 100;

/** Forgets the cards of sessions that aren't put away any more: were they archived again, it was somebody else's doing. */
async function forgetBack(root: Root): Promise<void> {
	const { cards } = await root.get(DismissedStore, {});
	const all = await whole((at) => cards.all.page({}, PAGE, root, at));
	const away = await stillAway(all, root);
	const back = all.filter((one) => !away.includes(one));
	if (back.length > 0) {
		await forgetCards(
			back.map(({ card }) => card.agent.id),
			root,
		);
	}
}

/** Those of `all` whose sessions are archived now. */
export async function stillAway<T extends Pick<Dismissed, "card">>(all: readonly T[], root: Root): Promise<T[]> {
	if (all.length === 0) {
		return [];
	}
	const workspaces = all.map(({ card }) => card.agent.id as WorkspaceId);
	const answers = await (await root.get(Things, {})).archivedOf({ workspaces }, root);
	const away = new Set<string>(answers.flatMap(({ workspace, archived }) => (archived ? [workspace] : [])));
	return all.filter(({ card }) => away.has(card.agent.id));
}

/** Whom operator `by` dismissed from grid `grid` and can bring back, the latest first. */
export async function dismissedBy(by: SessionId, grid: ThingId, root: Root): Promise<Dismissed[]> {
	const { cards } = await root.get(DismissedStore, {});
	return stillAway((await cards.of.page({ grid, by }, PAGE, root)).items, root);
}

/** Agent `agent` as it is on `board`, for operator `by` to bring back. What it meant to do is over. */
export function cardOf(board: Board, agent: Agent, by: SessionId): Card {
	const ofIt = ({ a, b }: Link) => a === agent.id || b === agent.id;
	return {
		by,
		agent: planning(agent, undefined),
		links: board.links.filter(ofIt),
		severed: board.severed.filter(ofIt),
	};
}

/** Keeps `cards`, once their sessions are put away. */
export const keepCards = async (grid: ThingId, cards: readonly Card[], root: Root) =>
	(await root.get(DismissedStore, {})).keep({ grid, at: epochNow(), cards: [...cards] }, root);

export const forgetCards = async (sessions: readonly SessionId[], root: Root) =>
	(await root.get(DismissedStore, {})).forget({ sessions: [...sessions] }, root);

/** Forgets all of a grid that is deleted. */
export const dropCards = async (grid: ThingId, root: Root) => (await root.get(DismissedStore, {})).drop({ grid }, root);
