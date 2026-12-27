// Which notes were deleted, and by whom: the activity of every grid that showed one says so. Nothing else is left of them.

import { EpochMs, eq, json, method, obj, queries, query, str, ThingId } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { DeletedNote } from "./seen.ts";

const Deleted = kurowirePlugin.table("deleted-notes", {
	version: 1,
	columns: { id: str(), grid: ThingId, at: EpochMs, note: json(DeletedNote, { version: 1 }) },
	key: ["id"],
	indexes: { by_grid: ["grid", "at"] },
});

export const DeletedNotes = kurowirePlugin.local("deleted-notes", {
	version: 1,
	params: {},
	members: {
		notes: queries(DeletedNote, { of: obj({ grid: ThingId }) }),
		add: method(obj({ grid: ThingId, note: DeletedNote })),
		drop: method(obj({ grid: ThingId })),
	},
});

/** How many of a grid's its page shows. */
export const DELETED_SHOWN = 50;

export function serveDeletedNotes(host: PluginHost): void {
	host.serve(DeletedNotes, (_params, self) => {
		const table = self.table(Deleted);
		return {
			notes: self.queries(
				table,
				{ map: ({ note }) => note, reads: ["note"] },
				{
					of: ({ grid }: { grid: ThingId }) =>
						query(Deleted)
							.where((row) => eq(row.grid, grid))
							.orderBy((row) => row.at, "desc"),
				},
			),
			add: ({ grid, note }, ctx) =>
				self.tx(async (tx) => {
					tx.put(table, { id: note.id, grid, at: note.at, note });
					return null;
				}, ctx),
			drop: ({ grid }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(table, (row) => eq(row.grid, grid));
					return null;
				}, ctx),
		};
	});
}
