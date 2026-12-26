// The grid kind on the server: what is done as one is made and deleted, and what it answers whom.

import { epochNow } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { GridKind } from "../contract.ts";
import { dropCards } from "../dismissed.ts";
import { HomeStore } from "../homes.ts";
import { openAgain } from "../ops/settling.ts";
import type { PluginHost } from "../root.ts";
import { KurowireStore } from "../store.ts";
import { agentCalls } from "./agents.ts";
import { callsOf } from "./calls.ts";
import { cellCalls } from "./cells.ts";
import { protocolCalls } from "./protocols.ts";
import { sectorCalls } from "./sectors.ts";
import { gridState } from "./state.ts";
import { taskCalls } from "./tasks.ts";
import { wholeCalls } from "./whole.ts";

export function serveGrid(host: PluginHost): void {
	thingServer(host, GridKind, {
		making: async ({ thing, workspace }, ctx) => {
			await (await ctx.get(KurowireStore, {})).start({ grid: thing, place: workspace, at: epochNow() }, ctx);
		},
		deleted: async (thing, ctx) => {
			const store = await ctx.get(KurowireStore, {});
			// Its agents' sessions stay, where they work: with nobody to close its sectors, their folders do too.
			const row = await store.read({ grid: thing }, ctx);
			await openAgain({ grid: thing, root: ctx }, row?.board.agents ?? []);
			await store.drop({ grid: thing }, ctx);
			await (await ctx.get(HomeStore, {})).drop({ grid: thing }, ctx);
			await dropCards(thing, ctx);
		},
		implement: (args) => {
			const calls = callsOf(args);
			return {
				...gridState(args),
				...agentCalls(calls),
				...cellCalls(calls),
				...sectorCalls(calls),
				...protocolCalls(calls),
				...taskCalls(calls),
				...wholeCalls(calls),
			};
		},
	});
}
