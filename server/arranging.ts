// What an operator does with the grid as a surface: reads where everything stands, puts it elsewhere, and has the people who
// look at it see something.

import { epochNow, forbidden, invalid } from "@earendil-works/pi-roam/v1";
import { aboutOf, arrange, shown, standingIn } from "../board/arranging.ts";
import { type Board, sectorOf } from "../board.ts";
import { newId } from "../deliver.ts";
import type { Actor } from "../ops/site.ts";
import type { Root } from "../root.ts";
import type { Agent } from "../shapes.ts";
import { edit } from "../store.ts";
import { actorOf } from "./callers.ts";
import type { Calls, Members } from "./calls.ts";

export const arrangingCalls = ({ grid, caller, workspace, eyes, asked, onGrid }: Calls) => {
	/** Does `fn` for an operator that only looks: it may while the grid is frozen, too. */
	const looking = <T>(ctx: Root, fn: (operator: Agent, board: Board) => Promise<T>): Promise<T> =>
		onGrid(ctx, async (_site, board) => {
			const thawed = { ...board, settings: { ...board.settings, frozen: false } };
			return fn(operatorOf(actorOf(thawed, caller, workspace)), board);
		});
	return {
		standing: ({ sector }, ctx) =>
			looking(ctx, async (_operator, board) => {
				checkSector(board, sector);
				return standingIn(board, sector);
			}),
		arrange: (how, ctx) =>
			asked(ctx, async ({ root }, actor) => {
				const { id: operator, name: by } = operatorOf(actor);
				const step = { id: newId(), operator, by, at: epochNow() };
				const board = await edit(grid, (now) => arrange(now, how, step), root);
				const { sector, ids } = aboutOf(board, how);
				return { sector, ids: [...ids], all: standingIn(board, sector) };
			}),
		look: async ({ show }, ctx) => {
			const asking = async ({ id: operator, name: by, sector }: Agent, board: Board) => ({
				operator,
				by,
				...(show === undefined ? {} : { show: shown(board, show, sector) }),
			});
			return eyes.ask(
				show === undefined
					? await looking(ctx, asking)
					: await asked(ctx, (_site, actor, board) => asking(operatorOf(actor), board)),
				ctx,
			);
		},
		seen: ({ asked: id, look }, ctx) => eyes.answer({ asked: id, look }, ctx),
	} satisfies Partial<Members>;
};

/** The operator that asks: a person has the page for all of it. */
function operatorOf({ operator }: Actor): Agent {
	if (operator === null) {
		throw forbidden("kurowire: only an operator does this");
	}
	return operator;
}

function checkSector(board: Board, id: string): void {
	if (sectorOf(board, id) === undefined) {
		throw invalid("args", "kurowire: that sector is closed");
	}
}
