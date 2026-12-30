// What would end with agents that are stopped, taken off the grid or moved, and that no undo brings back: their runs, the
// tasks that have no answer yet, their daemons.

import type { Data } from "./kurowire.ts";
import type { Agent, Daemon, TaskLine } from "./shapes.ts";
import type { StatusStore } from "./stores/statuses.ts";

export interface Stake {
	readonly working: readonly Agent[];
	/** Tasks they have, and tasks they gave whose answer they wait for. */
	readonly had: readonly TaskLine[];
	readonly gave: readonly TaskLine[];
	readonly daemons: readonly Daemon[];
}

interface There {
	readonly data: Data;
	readonly statuses: StatusStore;
}

/** The agents that go with the cards `ids`: a cell goes with who is in it. */
export const agentsIn = ({ agents }: Data, ids: readonly string[]): Agent[] =>
	agents.filter(({ id, cell }) => ids.includes(id) || (cell !== null && ids.includes(cell)));

/** Whether an agent is in the middle of a run: one that asks the person something is, too. */
export const isAtWork = (statuses: StatusStore, id: string): boolean =>
	["working", "needs-you"].includes(statuses.of(id).activity);

export function stakeOf({ data, statuses }: There, agents: readonly Agent[]): Stake {
	const ids = new Set<string>(agents.map(({ id }) => id));
	const open = data.tasks.filter(({ state }) => state === "open");
	return {
		working: agents.filter(({ id }) => isAtWork(statuses, id)),
		had: open.filter(({ to }) => ids.has(to)),
		gave: open.filter(({ from, to }) => ids.has(from) && !ids.has(to)),
		daemons: data.daemons.filter(({ to }) => ids.has(to)),
	};
}

/** Who of `ids` would work in another folder in the middle of a run, moved to sector `to`. */
export function movedAtWork({ data, statuses }: There, ids: readonly string[], to: string): readonly Agent[] {
	const folderOf = (id: string) => data.sectors.find((sector) => sector.id === id)?.workdir;
	return data.agents.filter(
		({ id, sector }) => ids.includes(id) && isAtWork(statuses, id) && folderOf(sector) !== folderOf(to),
	);
}
