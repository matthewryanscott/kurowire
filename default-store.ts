// What was changed and deleted of the roles and protocols that come with Kurowire, for all projects of this Pi. Nothing here
// checks a caller: `ops/roles.ts` and the library do.

import {
	arr,
	bool,
	EpochMs,
	epochNow,
	evolveTable,
	invalid,
	json,
	method,
	obj,
	opt,
	queries,
	query,
	type Static,
	str,
} from "@earendil-works/pi-roam/v1";
import { folded } from "./board/names.ts";
import { allOf, changeOf, DefaultKind, DefaultRow, defaultsOf, OURS } from "./defaults.ts";
import { kurowirePlugin } from "./plugin.ts";
import { pastOf } from "./role-store.ts";
import { freeRoleName } from "./roles/here.ts";
import { Changer } from "./roles/kept.ts";
import type { PluginHost } from "./root.ts";
import { Id, orNull, Protocol, ProtocolV1, Role } from "./shapes.ts";
import { sure } from "./sure.ts";

const KEPT_V1 = {
	role: orNull(Role),
	protocol: orNull(ProtocolV1),
	by: orNull(Changer),
	before: orNull(obj({ role: orNull(Role) })),
	past: arr(str()),
};
const Kept = obj({ ...KEPT_V1, protocol: orNull(Protocol) });
const DefaultsV1 = kurowirePlugin.table("defaults", {
	version: 1,
	columns: { id: str(), kind: str(), saved: EpochMs, gone: bool(), kept: json(obj(KEPT_V1), { version: 1 }) },
	key: ["id"],
	indexes: { by_saved: ["saved"] },
});
/** Version 2: a protocol's notes may stand on one card, and be tinted. */
const Defaults = evolveTable(DefaultsV1, (t) =>
	t.json("kept", json(Kept, { version: 2, migrate: (old) => old as unknown as Static<typeof Kept> })),
);

export const DefaultStore = kurowirePlugin.local("default-store", {
	version: 1,
	params: {},
	members: {
		rows: queries(DefaultRow, { all: obj({}) }),
		/** `seen`: as who changes it saw it last; refused where somebody else changed it since. */
		saveRole: method(obj({ role: Role, by: Changer, seen: opt(EpochMs) })),
		saveProtocol: method(obj({ protocol: Protocol })),
		remove: method(obj({ kind: DefaultKind, id: Id, by: orNull(Changer), seen: opt(EpochMs) })),
		/** Deletes all of a kind, and whatever a later version adds to them. */
		removeAll: method(obj({ kind: DefaultKind, by: orNull(Changer) })),
		/** Puts back a role as a person had left it, under another name where its own is taken. */
		putBack: method(obj({ id: Id, by: Changer }), Role),
		/** Puts back all of a kind, each as a person had left it. */
		bring: method(obj({ kind: DefaultKind })),
	},
});

/** The most rows there may be to read: far more than defaults. */
export const DEFAULTS_MAX = 500;

/** `row` there again, as a person had left it. */
const back = (row: DefaultRow): DefaultRow => ({
	...row,
	gone: false,
	role: row.before === null ? row.role : row.before.role,
	before: null,
});

/** What a person had left a role as, once `by` changes it. */
function leftBefore(row: DefaultRow | undefined, by: Changer | null): DefaultRow["before"] {
	if (by?.kind !== "operator") {
		return null;
	}
	return row?.by?.kind === "operator" ? row.before : { role: row?.role ?? null };
}

function checkSeen(row: DefaultRow | undefined, name: string, seen: EpochMs | undefined): void {
	if (row !== undefined && seen !== undefined && row.saved !== seen) {
		const who = row.by?.name || "Somebody";
		throw invalid("args", `kurowire: ${who} ${row.gone ? "deleted" : "changed"} ${name} meanwhile`);
	}
}

export function serveDefaultStore(host: PluginHost): void {
	host.serve(DefaultStore, (_params, self) => {
		const table = self.table(Defaults);
		type Tx = Parameters<Parameters<typeof self.tx>[0]>[0];
		const read = async (tx: Tx): Promise<DefaultRow[]> => {
			const found: DefaultRow[] = [];
			for await (const { kept, kind, ...row } of tx.rows(table, query(Defaults))) {
				found.push({ ...row, kind: kind as DefaultKind, ...kept });
			}
			return found;
		};
		const put = (tx: Tx, { id, kind, gone, saved, ...kept }: DefaultRow) =>
			// Later than before, however fast one change follows another: they are told apart by it.
			tx.put(table, { id, kind, gone, saved: Math.max(epochNow(), saved + 1) as EpochMs, kept });
		const fresh = (kind: DefaultKind, id: string): DefaultRow => ({
			...{ id, kind, saved: 0 as EpochMs, gone: false, role: null, protocol: null },
			...{ by: null, before: null, past: [] },
		});
		return {
			rows: self.queries(
				table,
				{
					map: ({ kept, kind, ...row }) => ({ ...row, kind: kind as DefaultKind, ...kept }),
					reads: ["id", "kind", "saved", "gone", "kept"],
				},
				{ all: (_none: Record<never, never>) => query(Defaults).orderBy((row) => row.saved, "desc") },
			),
			saveRole: ({ role, by, seen }, ctx) =>
				self.tx(async (tx) => {
					const { all } = defaultsOf("role", await read(tx));
					const was = all.find((each) => each.one.id === role.id);
					if (was === undefined) {
						throw invalid("args", "kurowire: that role is gone");
					}
					const { one, row } = was;
					checkSeen(row, one.name, seen);
					const twin = all.find(
						(other) => other !== was && other.row?.gone !== true && folded(other.one.name) === folded(role.name),
					);
					if (twin !== undefined) {
						throw invalid("args", `kurowire: there is a default named ${twin.one.name} already`);
					}
					const isKept = OURS.role.some(({ id }) => id === role.id) && changeOf("role", role) === undefined;
					put(tx, {
						...(row ?? fresh("role", role.id)),
						...{ gone: false, role: isKept ? null : role, by },
						before: leftBefore(row, by),
						past: pastOf({ role: one, past: row?.past ?? [] }, role.brief),
					});
					return null;
				}, ctx),
			saveProtocol: ({ protocol }, ctx) =>
				self.tx(async (tx) => {
					const { all } = defaultsOf("protocol", await read(tx));
					const was = all.find(({ one }) => one.id === protocol.id);
					if (was === undefined || was.row?.gone === true) {
						throw invalid("args", "kurowire: that protocol is gone");
					}
					const isKept =
						OURS.protocol.some(({ id }) => id === protocol.id) && changeOf("protocol", protocol) === undefined;
					put(tx, { ...(was.row ?? fresh("protocol", protocol.id)), protocol: isKept ? null : protocol });
					return null;
				}, ctx),
			remove: ({ kind, id, by, seen }, ctx) =>
				self.tx(async (tx) => {
					const was = defaultsOf(kind, await read(tx)).all.find(({ one }) => one.id === id);
					if (was !== undefined && was.row?.gone !== true) {
						checkSeen(was.row, was.one.name, seen);
						put(tx, { ...(was.row ?? fresh(kind, id)), gone: true, by, before: leftBefore(was.row, by) });
					}
					return null;
				}, ctx),
			removeAll: ({ kind, by }, ctx) =>
				self.tx(async (tx) => {
					const { all } = defaultsOf(kind, await read(tx));
					for (const { one, row } of all) {
						if (row?.gone !== true) {
							put(tx, { ...(row ?? fresh(kind, one.id)), gone: true, by, before: leftBefore(row, by) });
						}
					}
					put(tx, { ...fresh(kind, allOf(kind)), gone: true, by });
					return null;
				}, ctx),
			putBack: ({ id, by }, ctx) =>
				self.tx(async (tx) => {
					const { all } = defaultsOf("role", await read(tx));
					const row = all.find(({ one }) => one.id === id)?.row;
					if (row?.gone !== true) {
						throw invalid("args", "kurowire: that role isn't among those deleted any more");
					}
					const there = back(row);
					const role = there.role ?? sure(OURS.role.find((each) => each.id === id));
					const taken = all.filter((other) => other.row?.gone !== true).map(({ one }) => one.name);
					const named = { ...role, name: freeRoleName(taken, role.name) };
					put(tx, { ...there, by, role: named.name === role.name ? there.role : named });
					return named;
				}, ctx),
			bring: ({ kind }, ctx) =>
				self.tx(async (tx) => {
					const gone = (await read(tx)).filter((row) => row.kind === kind && row.gone);
					for (const row of gone) {
						if (row.id === allOf(kind)) {
							tx.delete(table, { id: row.id });
						} else {
							put(tx, back(row));
						}
					}
					return null;
				}, ctx),
		};
	});
}
