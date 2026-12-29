// An operator's own tools: two at hand, the rest in scripts.

import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { TOOLS } from "../briefing.ts";
import type { Desk } from "../shapes.ts";
import { arrangingTools, viewTools } from "./arranging.ts";
import { cellTools } from "./cells.ts";
import { crewTools, spawnTool } from "./crew.ts";
import { groupTools } from "./groups.ts";
import { noteTools } from "./notes.ts";
import { type Held, scripted } from "./on-grid.ts";
import { protocolTools } from "./protocols.ts";
import { roleTools } from "./roles.ts";
import { mergeTool, openSectorTool, sectorTools } from "./sectors.ts";
import { wholeTools } from "./whole.ts";

/** Those that put agents on the grid: not there where a person keeps that to themselves. */
const SPAWNING: ReadonlySet<string> = new Set([
	TOOLS.spawn,
	...["protocols", "run_protocol", "bring_back"].map((verb) => scripted(verb).name),
]);

export function operatorTools(held: Held, may: Desk["may"]): HarnessTool[] {
	const all = [
		spawnTool(held),
		openSectorTool(held),
		...crewTools(held),
		...cellTools(held),
		...arrangingTools(held),
		...viewTools(held),
		...noteTools(held),
		...groupTools(held),
		...roleTools(held),
		...sectorTools(held),
		...(may.merge ? [mergeTool(held)] : []),
		...protocolTools(held),
		...wholeTools(held),
	];
	return may.spawn ? all : all.filter(({ name }) => !SPAWNING.has(name));
}
