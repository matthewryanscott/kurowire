// What an operator does with work that is under way.

import { arr, described, obj, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { folded } from "../board/names.ts";
import { type Desk, Name } from "../shapes.ts";
import { targetNamed } from "./names.ts";
import { gridTool, type Held, scripted } from "./on-grid.ts";

/** An agent or a cell by its name, the calling one too: that it can't stop itself is the server's to say. */
const anyNamed = (desk: Desk, name: string): string =>
	folded(name) === folded(desk.me.name) ? desk.me.id : targetNamed(desk, name);

export const wholeTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("stop"),
		description:
			"Ends the run of agents at work: ones you spawned, or that are on a task you gave, and never one a person is talking with. What they " +
			"did so far stays. Answers who was `stopped`, and who was `left` and why. Whoever waits for a task of one that was stopped is told.",
		parameters: obj({
			agents: arr(described(Name, "An agent's name, or a cell's: then all in it."), { min: 1, max: 100 }),
		}),
		answers: obj({ stopped: arr(str()), left: arr(obj({ name: str(), why: str() })) }),
		run: ({ agents }, { use, desk, ctx }) => use.stop({ ids: agents.map((name) => anyNamed(desk, name)) }, ctx),
	}),
];
