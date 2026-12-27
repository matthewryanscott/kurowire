// The roles people and operators saved, each in a library: that of a project or Pi's own. A role that was deleted stays for
// a while, so that it can be put back. Nothing here checks a caller: `ops/roles.ts` does.

import {
	and,
	arr,
	bool,
	EpochMs,
	epochNow,
	eq,
	invalid,
	json,
	method,
	obj,
	opt,
	queries,
	query,
	type Static,
	str,
	ThingId,
} from "@earendil-works/pi-roam/v1";
import { folded } from "./board/names.ts";
import { inTurn } from "./lists.ts";
import { kurowirePlugin } from "./plugin.ts";
import { freeRoleName, markOf } from "./roles/here.ts";
import { Changer } from "./roles/kept.ts";
import type { PluginHost } from "./root.ts";
import { Id, orNull, Role } from "./shapes.ts";

const Before = obj({ role: Role, library: ThingId });
/** What is kept of a role beside where and when. */
const Kept = obj({ role: Role, by: orNull(Changer), before: orNull(Before), past: arr(str()) });

const Roles = kurowirePlugin.table("roles", {
	version: 1,
	columns: { id: str(), library: ThingId, saved: EpochMs, gone: bool(), kept: json(Kept, { version: 1 }) },
	key: ["id"],
	indexes: { by_library: ["library", "saved"], by_saved: ["saved"] },
});

const Row = obj({
	id: Id,
	library: ThingId,
	saved: EpochMs,
	gone: bool(),
	role: Role,
	by: orNull(Changer),
	before: orNull(Before),
	past: arr(str()),
});
export type RoleRow = Static<typeof Row>;

/** Which role, as who changes it saw it last: refused where somebody else saved it since. */
const WHICH = { id: Id, seen: opt(EpochMs), by: Changer };

export const RoleStore = kurowirePlugin.local("role-store", {
	version: 1,
	params: {},
	members: {
		roles: queries(Row, { all: obj({}) }),
		read: method(obj({ id: Id }), orNull(Row)),
		/** Saves a role in `library`, wherever it was before; a new one where there is none by its id. */
		save: method(obj({ ...WHICH, library: ThingId, role: Role, isNew: bool() })),
		remove: method(obj(WHICH)),
		/** Puts back one that was deleted, as a person had left it; under another name where its own is taken. */
		putBack: method(obj({ id: Id, by: Changer }), Role),
		/** Takes roles in from where they were kept before 0.16; one that is here already stays as it is. */
		bring: method(obj({ library: ThingId, roles: arr(Role) })),
		drop: method(obj({ library: ThingId })),
	},
});

/** The most roles there may be to show, those that were deleted too. */
export const ROLES_MAX = 2000;
/** How many of a library's deleted ones can be put back: the last ones. */
const GONE_MAX = 20;

type Stored = RoleRow;
/** A role as a person had left it: what comes back once an operator's change is taken back. */
const leftBefore = (row: Stored | undefined, by: Changer): Stored["before"] => {
	if (row === undefined || by.kind === "person") {
		return null;
	}
	return row.by?.kind === "operator" ? row.before : { role: row.role, library: row.library };
};

/** How many of a role's earlier texts are known again. */
const PAST_MAX = 30;
/** The marks of what a role said until now, once it says `brief`. */
export const pastOf = (
	row: { readonly role: Pick<Role, "brief">; readonly past: string[] } | undefined,
	brief: string,
): string[] =>
	row === undefined || row.role.brief === brief
		? (row?.past ?? [])
		: [...row.past, markOf(row.role.brief)].slice(-PAST_MAX);

/** Later than `last`, however fast one save follows another: they are told apart by when they were. */
const after = (last: EpochMs | undefined) => Math.max(epochNow(), (last ?? 0) + 1) as EpochMs;

export function serveRoleStore(host: PluginHost): void {
	host.serve(RoleStore, (_params, self) => {
		const roles = self.table(Roles);
		type Tx = Parameters<Parameters<typeof self.tx>[0]>[0];
		const read = async (tx: Tx, id: string): Promise<Stored | undefined> => {
			const row = await tx.get(roles, { id });
			return row === undefined
				? undefined
				: { id: row.id, library: row.library, saved: row.saved, gone: row.gone, ...row.kept };
		};
		const put = (tx: Tx, { id, library, saved, gone, ...kept }: Stored) =>
			tx.put(roles, { id, library, saved, gone, kept });
		/** The roles of a library, the last saved first: those there are, or those that were deleted. */
		const of = async (tx: Tx, library: ThingId, gone: boolean): Promise<Pick<Stored, "id" | "role">[]> => {
			const found: Pick<Stored, "id" | "role">[] = [];
			const wanted = query(Roles)
				.where((row) => and(eq(row.library, library), eq(row.gone, gone)))
				.orderBy((row) => row.saved, "desc");
			for await (const { id, kept } of tx.rows(roles, wanted)) {
				found.push({ id, role: kept.role });
			}
			return found;
		};
		/** Refuses what was read before somebody else saved it. */
		const checkSeen = (row: Stored | undefined, seen: EpochMs | undefined) => {
			if (row !== undefined && seen !== undefined && row.saved !== seen) {
				const who = row.by?.name || "Somebody";
				throw invalid("args", `kurowire: ${who} ${row.gone ? "deleted" : "changed"} ${row.role.name} meanwhile`);
			}
		};
		return {
			roles: self.queries(
				roles,
				{
					map: ({ id, library, saved, gone, kept }) => ({ id, library, saved, gone, ...kept }),
					reads: ["id", "library", "saved", "gone", "kept"],
				},
				{ all: (_none: Record<never, never>) => query(Roles).orderBy((row) => row.saved, "desc") },
			),
			read: ({ id }, ctx) => self.tx(async (tx) => (await read(tx, id)) ?? null, ctx),
			save: ({ id, seen, by, library, role, isNew }, ctx) =>
				self.tx(async (tx) => {
					const row = await read(tx, id);
					if (row === undefined && !isNew) {
						throw invalid("args", "kurowire: that role is gone");
					}
					checkSeen(row, seen);
					// Two of one name there may be from before: each can be changed for all that.
					const keepsName =
						row?.gone === false && row.library === library && folded(row.role.name) === folded(role.name);
					const twin = (await of(tx, library, false)).find(
						(other) => other.id !== id && folded(other.role.name) === folded(role.name),
					);
					if (twin !== undefined && !keepsName) {
						throw invalid("args", `kurowire: there is a role named ${twin.role.name} there already`);
					}
					const past = pastOf(row, role.brief);
					put(tx, {
						id,
						library,
						saved: after(row?.saved),
						gone: false,
						role,
						by,
						before: leftBefore(row, by),
						past,
					});
					return null;
				}, ctx),
			remove: ({ id, seen, by }, ctx) =>
				self.tx(async (tx) => {
					const row = await read(tx, id);
					if (row === undefined || row.gone) {
						return null;
					}
					checkSeen(row, seen);
					put(tx, { ...row, saved: after(row.saved), gone: true, by, before: leftBefore(row, by) });
					const deleted = (await of(tx, row.library, true)).filter((each) => each.id !== id);
					for (const { id: old } of deleted.slice(GONE_MAX - 1)) {
						tx.delete(roles, { id: old });
					}
					return null;
				}, ctx),
			putBack: ({ id, by }, ctx) =>
				self.tx(async (tx) => {
					const row = await read(tx, id);
					if (row?.gone !== true) {
						throw invalid("args", "kurowire: that role isn't among those deleted any more");
					}
					const { role, library } = row.before ?? row;
					const taken = (await of(tx, library, false)).map((other) => other.role.name);
					const back = { ...role, name: freeRoleName(taken, role.name) };
					put(tx, {
						id,
						library,
						saved: after(row.saved),
						gone: false,
						role: back,
						by,
						before: null,
						past: pastOf(row, role.brief),
					});
					return back;
				}, ctx),
			bring: ({ library, roles: all }, ctx) =>
				self.tx(async (tx) => {
					let saved: EpochMs | undefined;
					await inTurn(all, async (role) => {
						if ((await read(tx, role.id)) === undefined) {
							// The last one is the one that counts, of two of one name.
							saved = after(saved);
							put(tx, { id: role.id, library, saved, gone: false, role, by: null, before: null, past: [] });
						}
					});
					return null;
				}, ctx),
			drop: ({ library }, ctx) =>
				self.tx(async (tx) => {
					tx.deleteWhere(roles, (row) => eq(row.library, library));
					return null;
				}, ctx),
		};
	});
}
