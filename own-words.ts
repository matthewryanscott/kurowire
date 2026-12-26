// What a person adds, for every agent on a grid, to what Kurowire tells it: a text of their own. It is kept beside the grid
// and not in its board, so that no protocol takes it along and no agent's change of the board touches it.

import { eq, method, obj, queries, query, str, ThingId } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { OwnWords } from "./shapes.ts";

const Texts = kurowirePlugin.table("own-words", {
	version: 1,
	columns: { grid: ThingId, text: str() },
	key: ["grid"],
});

export const OwnWordsStore = kurowirePlugin.local("own-words", {
	version: 1,
	params: {},
	members: {
		texts: queries(obj({ text: str() }), { of: obj({ grid: ThingId }) }),
		/** Writes the text of grid `grid`; an empty one is none. */
		write: method(obj({ grid: ThingId, text: OwnWords })),
	},
});

export function serveOwnWords(host: PluginHost): void {
	host.serve(OwnWordsStore, (_params, self) => {
		const table = self.table(Texts);
		return {
			texts: self.queries(
				table,
				{ map: ({ text }) => ({ text }), reads: ["text"] },
				{ of: ({ grid }: { grid: ThingId }) => query(Texts).where((row) => eq(row.grid, grid)) },
			),
			write: ({ grid, text }, ctx) =>
				self.tx(async (tx) => {
					if (text === "") {
						tx.delete(table, { grid });
					} else {
						tx.put(table, { grid, text });
					}
					return null;
				}, ctx),
		};
	});
}
