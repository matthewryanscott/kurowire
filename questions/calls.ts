// Notes that an agent on the grid asks something. The questions its worker gives to Pi (`tool.ts`).

import { agentOf } from "../board.ts";
import { taskAtHand } from "../ops/turns.ts";
import { notHere, sessionOfAgent } from "../server/callers.ts";
import type { Calls, Members } from "../server/calls.ts";
import { takeBack } from "./closing.ts";
import { AskedStore } from "./store.ts";

export const askCalls = ({ grid, caller, onGrid }: Calls) =>
	({
		ask: ({ id, at, about, waits, questions }, ctx) =>
			onGrid(ctx, async ({ root }, board) => {
				const session = sessionOfAgent(caller);
				if (agentOf(board, session) === undefined) {
					throw notHere();
				}
				const task = await taskAtHand(session, root);
				const left = Array.from({ length: questions }, (_one, n) => n);
				await (await root.get(AskedStore, {})).put(
					{ id, grid, session, at, about, waits, all: questions, left, sendings: [], task, closed: null },
					root,
				);
				return null;
			}),
		unask: (what, ctx) =>
			onGrid(ctx, async ({ root }) => {
				await takeBack(sessionOfAgent(caller), what, root);
				return null;
			}),
	}) satisfies Partial<Members>;
