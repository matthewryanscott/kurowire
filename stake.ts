// What would end with agents that are stopped, taken off the grid or moved, and that no undo brings back: their runs, the
// tasks that have no answer yet, their daemons. An action that would end some of it asks first.

import type { Data } from "./kurowire.ts";
import type { Agent, Daemon, Task } from "./shapes.ts";
import type { StatusStore } from "./stores/statuses.ts";

export interface Stake {
	readonly working: readonly Agent[];
	/** Tasks they have, and tasks they gave whose answer they wait for. */
	readonly had: readonly Task[];
	readonly gave: readonly Task[];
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

/** Where `agent` works once it is off the grid, in words, where that is another folder than now. */
export function folderOff({ homes, sectors }: Data, { id, sector }: Agent): string | undefined {
	const now = sectors.find((each) => each.id === sector)?.workdir ?? "";
	const home = homes.find((each) => each.id === id)?.folder;
	if (home !== undefined) {
		return home === now ? undefined : home;
	}
	return now === "" ? undefined : "the project's folder";
}

/**
 * Whether taking the cards `ids` off the grid ends something for good. One that keeps its session goes on with its run,
 * but maybe in another folder.
 */
export function endsWith(there: There, ids: readonly string[], archive: boolean): boolean {
	const { working, had, gave, daemons } = stakeOf(there, agentsIn(there.data, ids));
	const touched = archive ? working : working.filter((agent) => folderOff(there.data, agent) !== undefined);
	return touched.length + had.length + gave.length + daemons.length > 0;
}

/** Who of `ids` would work in another folder in the middle of a run, moved to sector `to`. */
export function movedAtWork({ data, statuses }: There, ids: readonly string[], to: string): readonly Agent[] {
	const folderOf = (id: string) => data.sectors.find((sector) => sector.id === id)?.workdir;
	return data.agents.filter(
		({ id, sector }) => ids.includes(id) && isAtWork(statuses, id) && folderOf(sector) !== folderOf(to),
	);
}
