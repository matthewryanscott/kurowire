// What agents left running, kept by the server: what it was called, what was said of it and how it ended stay true after a
// restart. Whether it runs still the machine says, not this.

import {
	and,
	bool,
	EpochMs,
	eq,
	json,
	lt,
	method,
	obj,
	queries,
	query,
	type Static,
	str,
	ThingId,
} from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost, Root } from "../root.ts";
import { whole } from "../store.ts";
import { Change, changed, Kept } from "./shape.ts";

/** `live`: it runs, or its agent has yet to be told that it doesn't any more. */
const Runs = kurowirePlugin.table("runs", {
	version: 1,
	columns: { id: str(), grid: ThingId, live: bool(), at: EpochMs, kept: json(Kept, { version: 1 }) },
	key: ["id"],
	indexes: { by_grid: ["grid", "at"], by_live: ["live", "at"] },
});
const RunRow = obj({ grid: ThingId, kept: Kept });
export type RunRow = Static<typeof RunRow>;

export const RunStore = kurowirePlugin.local("runs", {
	version: 1,
	params: {},
	members: {
		runs: queries(RunRow, { of: obj({ grid: ThingId }), live: obj({}) }),
		put: method(RunRow),
		change: method(Change),
		/** Forgets those of a grid that is gone. */
		drop: method(obj({ grid: ThingId })),
		/** Forgets those that are over and began before `before`. */
		forget: method(obj({ before: EpochMs })),
	},
});

/** The most a page is told of a grid, and that are looked after at once. */
export const RUNS_SHOWN = 100;
export const RUNS_LIVE = 1000;

export const isLive = ({ run, wake }: Kept) => run.state === "running" || wake;

/** All that is kept of grid `grid`. */
export async function runsOf(grid: ThingId, root: Root): Promise<readonly Kept[]> {
	const { runs } = await root.get(RunStore, {});
	return (await whole((at) => runs.of.page({ grid }, RUNS_SHOWN, root, at))).map(({ kept }) => kept);
}

export function serveRunStore(host: PluginHost): void {
	host.serve(RunStore, (_params, self) => {
		const table = self.table(Runs);
		return {
			runs: self.queries(
				table,
				{ map: ({ grid, kept }) => ({ grid, kept }), reads: ["grid", "kept"] },
				{
					of: ({ grid }: { grid: ThingId }) =>
						query(Runs)
							.where((row) => eq(row.grid, grid))
							.orderBy((row) => row.at, "desc"),
					live: (_none: Record<never, never>) =>
						query(Runs)
							.where((row) => eq(row.live, true))
							.orderBy((row) => row.at, "asc"),
				},
			),
			put: ({ grid, kept }, ctx) =>
				self.tx(async (tx) => {
					tx.put(table, { id: kept.run.id, grid, live: isLive(kept), at: kept.run.at, kept });
					return null;
				}, ctx),
			change: (to, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(table, { id: to.id });
					if (row !== undefined && (to.was ?? row.kept.run.state) === row.kept.run.state) {
						const kept = changed(row.kept, to);
						tx.put(table, { ...row, live: isLive(kept), kept });
					}
					return null;
				}, ctx),
			drop: ({ grid }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(table, (row) => eq(row.grid, grid));
					return null;
				}, ctx),
			forget: ({ before }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(table, (row) => and(eq(row.live, false), lt(row.at, before)));
					return null;
				}, ctx),
		};
	});
}
