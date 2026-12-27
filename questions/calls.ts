// What an agent on the grid asks, written down for it. That Pi asks too, its worker sees to (`tool.ts`).

import { agentOf } from "../board.ts";
import { notHere, sessionOfAgent } from "../server/callers.ts";
import type { Calls, Members } from "../server/calls.ts";
import { checkMatter } from "./kept.ts";
import { AskedStore } from "./store.ts";

export const askCalls = ({ grid, caller, onGrid }: Calls) =>
	({
		ask: ({ id, at, matter }, ctx) =>
			onGrid(ctx, async ({ root }, board) => {
				const session = sessionOfAgent(caller);
				if (agentOf(board, session) === undefined) {
					throw notHere();
				}
				checkMatter(matter);
				const left = matter.questions.map((_one, n) => n);
				await (await root.get(AskedStore, {})).put({ id, grid, session, at, matter, left, sendings: [] }, root);
				return null;
			}),
	}) satisfies Partial<Members>;
