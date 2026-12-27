// What an operator is shown of its whole grid, by the names agents know. Data only: the contract has it, the tools too.

import { arr, bool, obj, oneOf, str } from "@earendil-works/pi-roam/v1";
import { DaemonRule, Hue, NoteScope } from "./shapes.ts";

/** A task between any two agents. Times are written as `2026-01-31T09:00:00.000Z`; `""`: not yet. */
export const SeenTask = obj({
	id: str(),
	title: str(),
	from: str(),
	to: str(),
	/** `waiting`: open, while its taker waits for answers itself. */
	state: oneOf("open", "waiting", "done", "failed", "cancelled"),
	since: str(),
	ended: str(),
	details: str(),
	/** The answer, or why there is none. */
	answer: str(),
});

const End = obj({ name: str(), kind: oneOf("agent", "cell", "note") });

export const Overview = obj({
	uplinks: arr(obj({ a: End, b: End })),
	cells: arr(obj({ name: str(), hue: Hue, goal: str(), lead: str(), sector: str(), agents: arr(str()) })),
	/** Those the operator may open. `sector`: `""` for a global one that isn't on this grid. */
	notes: arr(obj({ name: str(), document: str(), kind: str(), scope: NoteScope, sector: str() })),
	daemons: arr(
		obj({
			id: str(),
			name: str(),
			agent: str(),
			prompt: str(),
			rule: DaemonRule,
			on: bool(),
			skipBusy: bool(),
			next: str(),
			last: str(),
			/** What came of the last turn. `skipped`: its agent was busy; `missed`: Pi was off then, or the grid frozen. */
			outcome: oneOf("none", "sent", "skipped", "missed", "failed"),
		}),
	),
	/** Whom the operator dismissed itself and can bring back, the latest first. */
	dismissed: arr(obj({ name: str(), role: str(), sector: str(), at: str() })),
});
