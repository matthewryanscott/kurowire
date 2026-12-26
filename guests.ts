// What a session on a grid was before it came, and what was made of it: the folder it works in there, and the thing that
// closes its messaging. It is written down before anything is changed, and forgotten once all of it is as it was: so
// whatever comes between, a stop of the server too, there is enough left to go on with (`ops/settling.ts`).

import {
	arr,
	bool,
	eq,
	json,
	method,
	nul,
	obj,
	queries,
	query,
	SessionId,
	type Static,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import { Location } from "@earendil-works/pi-roam/v1/harness";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { orNull } from "./shapes.ts";

const Stay = obj({
	/** Where it worked before; `null`: in the project's folder, or nowhere. */
	home: orNull(Location),
	/** Where it was put to work; `null`: nowhere yet. */
	work: orNull(Location),
	fence: orNull(ThingId),
});
export const Guest = obj({
	session: SessionId,
	grid: ThingId,
	/** Whether it left and could not be settled then: Pi has it in its archive. */
	left: bool(),
	stay: Stay,
});
export type Guest = Static<typeof Guest>;

const Guests = kurowirePlugin.table("guests", {
	version: 1,
	columns: { session: SessionId, grid: ThingId, left: bool(), stay: json(Stay, { version: 1 }) },
	key: ["session"],
	indexes: { by_grid: ["grid"], by_left: ["left"] },
});

export const GuestStore = kurowirePlugin.local("guests", {
	version: 1,
	params: {},
	members: {
		guests: queries(Guest, { all: obj({}), left: obj({}), on: obj({ grid: ThingId }) }),
		read: method(obj({ session: SessionId }), union([Guest, nul()])),
		write: method(Guest),
		/** Writes those of `guests` nothing is known of yet. */
		add: method(obj({ guests: arr(Guest) })),
		forget: method(obj({ session: SessionId })),
	},
});

export function serveGuests(host: PluginHost): void {
	host.serve(GuestStore, (_params, self) => {
		const table = self.table(Guests);
		const map = ({ session, grid, left, stay }: Guest) => ({ session, grid, left, stay });
		return {
			guests: self.queries(
				table,
				{ map, reads: ["session", "grid", "left", "stay"] },
				{
					all: (_none: Record<never, never>) => query(Guests).orderBy((row) => row.session, "asc"),
					left: (_none: Record<never, never>) => query(Guests).where((row) => eq(row.left, true)),
					on: ({ grid }: { grid: ThingId }) => query(Guests).where((row) => eq(row.grid, grid)),
				},
			),
			read: ({ session }, ctx) =>
				self.tx(async (tx) => {
					const row = await tx.get(table, { session });
					return row === undefined ? null : map(row);
				}, ctx),
			write: (guest, ctx) =>
				self.tx(async (tx) => {
					tx.put(table, guest);
					return null;
				}, ctx),
			add: ({ guests }, ctx) =>
				self.tx(async (tx) => {
					for (const guest of guests) {
						// biome-ignore lint/performance/noAwaitInLoops: all in one transaction.
						if ((await tx.get(table, { session: guest.session })) === undefined) {
							tx.put(table, guest);
						}
					}
					return null;
				}, ctx),
			forget: ({ session }, ctx) =>
				self.tx(async (tx) => {
					tx.delete(table, { session });
					return null;
				}, ctx),
		};
	});
}
