// What each agent on a grid came to last (`shape.ts`), kept by the server. It is a copy of words that are the session's: it
// goes with the session, and soon after that is on no grid any more. An agent put back within minutes still has it.

import {
	type Context,
	contribute,
	eq,
	evolveTable,
	json,
	method,
	obj,
	queries,
	query,
	reportError,
	SessionId,
	type Static,
	sleep,
} from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { SessionRemoved } from "@earendil-works/pi-roam/v1/server/sessions";
import { runAsServer } from "../as-server.ts";
import { stateOf } from "../ops/settling.ts";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost, Root } from "../root.ts";
import { everyBoard, whole } from "../store.ts";
import { MINUTE } from "../time.ts";
import { End, EndV1, endFrom } from "./shape.ts";

const EndsV1 = kurowirePlugin.table("ends", {
	version: 1,
	columns: { session: SessionId, end: json(EndV1, { version: 1 }) },
	key: ["session"],
});
/** Version 2: with where something was asked by Pi's own way. */
const Ends = evolveTable(EndsV1, (t) =>
	t.json("end", json(End, { version: 2, migrate: (old) => endFrom(old as unknown as Static<typeof EndV1>) })),
);
const EndRow = obj({ session: SessionId, end: End });

export const EndStore = kurowirePlugin.local("ends", {
	version: 1,
	params: {},
	members: {
		ends: queries(EndRow, { of: obj({ session: SessionId }), all: obj({}) }),
		/** Keeps what `session` came to, unless a later one is kept. */
		put: method(EndRow),
		forget: method(obj({ session: SessionId })),
	},
});

export function serveEndStore(host: PluginHost): void {
	host.serve(EndStore, (_params, self) => {
		const table = self.table(Ends);
		return {
			ends: self.queries(
				table,
				{ map: ({ session, end }) => ({ session, end }), reads: ["session", "end"] },
				{
					of: ({ session }: { session: SessionId }) => query(Ends).where((row) => eq(row.session, session)),
					all: (_none: Record<never, never>) => query(Ends).orderBy((row) => row.session, "asc"),
				},
			),
			put: ({ session, end }, ctx) =>
				self.tx(async (tx) => {
					const before = await tx.get(table, { session });
					if (before === undefined || before.end.at <= end.at) {
						tx.put(table, { session, end });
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
	contribute(host, kurowirePlugin.id("ends-gone"), (self) => {
		self.contribute(SessionRemoved, async (session, ctx) => {
			await (await ctx.get(EndStore, {})).forget({ session }, ctx);
		});
		const runtime = self.registry(ServerRuntime);
		self.onLive((ctx) => lookAfter((run) => runAsServer(runtime.value.host, run, ctx), ctx));
	});
}

/** How often it is looked who is gone. */
const LOOK_MS = 10 * MINUTE;
const PAGE = 100;

async function lookAfter(asServer: (run: (root: Root) => Promise<void>) => Promise<void>, ctx: Context) {
	const isOver = () => ctx.abortSignal?.aborted === true;
	while (!isOver()) {
		// biome-ignore lint/performance/noAwaitInLoops: it is a clock.
		await asServer(forgetGone).catch((error) => {
			if (!isOver()) {
				reportError("kurowire: forgetting what those who are gone said last", error, ctx);
			}
		});
		await sleep(LOOK_MS, ctx).catch(() => undefined);
	}
}

/** Forgets those of sessions that are on no grid, or deleted. */
export async function forgetGone(root: Root): Promise<void> {
	const store = await root.get(EndStore, {});
	const all = await whole((at) => store.ends.all.page({}, PAGE, root, at));
	const on = new Set((await everyBoard(root)).flatMap(({ board }) => board.agents.map(({ id }) => id)));
	for (const { session } of all) {
		// biome-ignore lint/performance/noAwaitInLoops: nobody waits for it, and it is one read each.
		if (!on.has(session) || (await stateOf(session, root)) === "gone") {
			await store.forget({ session }, root);
		}
	}
}
