// Which role new agents start with: one of each library, so one of a project and one for every project. A default may be
// that of Pi's own library. It stays marked while it is deleted, so that it is that again once it is put back.

import { bool, method, obj, queries, query, type Static, str, ThingId } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { Id } from "./shapes.ts";

const Marks = kurowirePlugin.table("first-roles", {
	version: 1,
	columns: { library: ThingId, role: str() },
	key: ["library"],
});
const Mark = obj({ library: ThingId, role: Id });
export type Mark = Static<typeof Mark>;

export const FirstRoles = kurowirePlugin.local("first-roles", {
	version: 1,
	params: {},
	members: {
		marks: queries(Mark, { all: obj({}) }),
		/** Marks a role instead of the one of that library before; or no longer, where it is that one. */
		mark: method(obj({ library: ThingId, role: Id, on: bool() })),
		drop: method(obj({ library: ThingId })),
	},
});

/** The most libraries there may be to read. */
export const MARKS_MAX = 2000;

export function serveFirstRoles(host: PluginHost): void {
	host.serve(FirstRoles, (_params, self) => {
		const table = self.table(Marks);
		return {
			marks: self.queries(
				table,
				{ map: ({ library, role }) => ({ library, role }), reads: ["library", "role"] },
				{ all: (_none: Record<never, never>) => query(Marks) },
			),
			mark: ({ library, role, on }, ctx) =>
				self.tx(async (tx) => {
					if (on) {
						tx.put(table, { library, role });
					} else if ((await tx.get(table, { library }))?.role === role) {
						tx.delete(table, { library });
					}
					return null;
				}, ctx),
			drop: ({ library }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(table, { library });
					return null;
				}, ctx),
		};
	});
}
