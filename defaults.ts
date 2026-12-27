// The roles and protocols that come with Kurowire are defaults: a person changes and deletes them like their own. Only what
// was done to them is stored (`default-store.ts`), so that a better text in a later version reaches who never touched
// them, and what was deleted stays deleted. Here is what is left of them. Pure.

import { arr, bool, EpochMs, obj, oneOf, type Static, str } from "@earendil-works/pi-roam/v1";
import { PROTOCOLS, ROLES } from "./library.ts";
import { Changer } from "./roles/kept.ts";
import { Id, orNull, Protocol, Role } from "./shapes.ts";

export const DefaultKind = oneOf("role", "protocol");
export type DefaultKind = Static<typeof DefaultKind>;

/** What was done to a default. */
export const DefaultRow = obj({
	id: Id,
	kind: DefaultKind,
	saved: EpochMs,
	gone: bool(),
	/** What it says instead; `null`: what Kurowire says. */
	role: orNull(Role),
	protocol: orNull(Protocol),
	by: orNull(Changer),
	/** What a person had left it as before operators changed it; `null`: it is that. */
	before: orNull(obj({ role: orNull(Role) })),
	/** The marks of what a role said earlier (`markOf`). */
	past: arr(str()),
});
export type DefaultRow = Static<typeof DefaultRow>;

/** The row that says that all of a kind were deleted: those a later version brings are gone too. */
export const allOf = (kind: DefaultKind) => `kurowire:all-${kind}s`;

/** The defaults as Kurowire has them. */
export const OURS: { readonly [K in DefaultKind]: readonly Of<K>[] } = { role: ROLES, protocol: PROTOCOLS };
type Of<K extends DefaultKind> = NonNullable<DefaultRow[K]>;

export interface Standing<T> {
	readonly one: T;
	/** `undefined`: nobody touched it. */
	readonly row: DefaultRow | undefined;
}

/** The defaults of a kind as they are now, those that were deleted too, and whether any is gone. */
export function defaultsOf<K extends DefaultKind>(
	kind: K,
	rows: readonly DefaultRow[],
): { readonly all: readonly Standing<Of<K>>[]; readonly away: boolean } {
	const ours: readonly Of<K>[] = OURS[kind];
	const at = new Map(rows.filter((row) => row.kind === kind).map((row) => [row.id, row]));
	const allGone = at.has(allOf(kind));
	const there = ours
		.filter(({ id }) => at.has(id) || !allGone)
		.map((one) => ({ one: (at.get(one.id)?.[kind] ?? one) as Of<K>, row: at.get(one.id) }));
	// One that a person changed stays though a later version doesn't bring it any more.
	const left = [...at.values()].flatMap((row) => {
		const one = row[kind] as Of<K> | null;
		return one === null || ours.some(({ id }) => id === row.id) ? [] : [{ one, row }];
	});
	const all = [...there, ...left];
	return { all, away: allGone || all.some(({ row }) => row?.gone === true) };
}

/** The protocols that are there: Kurowire's as they are now, then `own`. */
export const protocolsWith = (rows: readonly DefaultRow[], own: readonly Protocol[]): Protocol[] => [
	...defaultsOf("protocol", rows).all.flatMap(({ one, row }) => (row?.gone === true ? [] : [one])),
	...own,
];

/** Whether default `one` says something else than Kurowire's; `original`: that, to set it back. */
export function changeOf<K extends DefaultKind>(kind: K, one: Of<K>): { readonly original: Of<K> } | undefined {
	const original = OURS[kind].find(({ id }) => id === one.id);
	return original === undefined || isSame(original, one) ? undefined : { original };
}
/** The same in each part Kurowire's has. */
const isSame = (original: object, one: object): boolean =>
	Object.entries(original).every(
		([part, value]) => JSON.stringify(value) === JSON.stringify((one as Readonly<Record<string, unknown>>)[part]),
	);
