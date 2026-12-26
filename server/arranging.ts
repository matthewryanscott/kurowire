// What an operator does with the grid as a surface: reads where everything stands, puts it elsewhere, and has the people who
// look at it see something.

import { epochNow, forbidden, invalid } from "@earendil-works/pi-roam/v1";
import { aboutOf, arrange, shown, standingIn } from "../board/arranging.ts";
import { type Board, sectorOf } from "../board.ts";
import { newId } from "../deliver.ts";
import type { Actor } from "../ops/site.ts";
import type { Agent } from "../shapes.ts";
import { edit } from "../store.ts";
import { actorOf } from "./callers.ts";
import type { Calls, Members } from "./calls.ts";

export const arrangingCalls = ({ grid, caller, workspace, eyes, asked, onGrid }: Calls) =>
	({
		standing: ({ sector }, ctx) =>
			onGrid(ctx, async (_site, board) => {
				// A look is allowed while the grid is frozen, too.
				operatorOf(actorOf({ ...board, settings: { ...board.settings, frozen: false } }, caller, workspace));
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
			const asking = await asked(ctx, async (_site, actor, board) => {
				const { id: operator, name: by, sector } = operatorOf(actor);
				return { operator, by, ...(show === undefined ? {} : { show: shown(board, show, sector) }) };
			});
			return eyes.ask(asking, ctx);
		},
		seen: ({ asked: id, look }, ctx) => eyes.answer({ asked: id, look }, ctx),
	}) satisfies Partial<Members>;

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
