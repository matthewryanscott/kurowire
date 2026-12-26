// Where a session worked before it was on a grid. It goes back there as it leaves (`ops/settling.ts`).

import { eq, json, method, obj, opt, queries, query, SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";

const Homes = kurowirePlugin.table("homes", {
	version: 1,
	columns: { session: SessionId, grid: ThingId, home: json(Location, { version: 1 }) },
	key: ["session"],
	indexes: { by_grid: ["grid"] },
});

export const HomeStore = kurowirePlugin.local("homes", {
	version: 1,
	params: {},
	members: {
		homes: queries(obj({ session: SessionId, home: Location }), { of: obj({ grid: ThingId }) }),
		/** Keeps where a session on grid `grid` worked before, unless that is known. */
		keep: method(obj({ session: SessionId, grid: ThingId, home: Location })),
		/** Where it did, and forgets it; without a `home`: nobody said. */
		take: method(obj({ session: SessionId, grid: ThingId }), obj({ home: opt(Location) })),
		/** Forgets all of a grid that was deleted. */
		drop: method(obj({ grid: ThingId })),
	},
});

export function serveHomes(host: PluginHost): void {
	host.serve(HomeStore, (_params, self) => {
		const homes = self.table(Homes);
		return {
			homes: self.queries(
				homes,
				{ map: ({ session, home }) => ({ session, home }), reads: ["session", "home"] },
				{ of: ({ grid }: { grid: ThingId }) => query(Homes).where((row) => eq(row.grid, grid)) },
			),
			keep: ({ session, grid, home }, ctx) =>
				self.tx(async (tx) => {
					if ((await tx.get(homes, { session }))?.grid !== grid) {
						tx.put(homes, { session, grid, home });
					}
					return null;
				}, ctx),
			take: ({ session, grid }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(homes, { session });
					if (row?.grid !== grid) {
						return {};
					}
					tx.delete(homes, { session });
					return { home: row.home };
				}, ctx),
			drop: ({ grid }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(homes, (row) => eq(row.grid, grid));
					return null;
				}, ctx),
		};
	});
}
