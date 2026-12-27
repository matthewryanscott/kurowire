// A role that somebody saved: where it counts, who changed it last, and what it was before an operator did. Data only: the
// contract has it, the page and the agents' tools too.

import { arr, bool, EpochMs, int, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";
import { Brief, Id, Name, orNull, Role, RolePlace } from "../shapes.ts";

/** Who changed a role: a person, or an operator and the person it acted for, each as they were called then. */
export const Changer = obj({ kind: oneOf("person", "operator"), name: str(), for: str() });
export type Changer = Static<typeof Changer>;

/** Where one can keep a role of one's own. */
export const OwnPlace = oneOf("project", "global");
export type OwnPlace = Static<typeof OwnPlace>;

/** A role as whoever asks sees it. */
export const SeenRole = obj({
	id: Id,
	name: Name,
	brief: Brief,
	operator: bool(),
	/** Whether new agents start with it, as far as it counts: it stays marked while it is deleted, and isn't it then. */
	first: bool(),
	at: RolePlace,
	/** How many places above the one asked about it is kept: which one that is. */
	above: int({ min: 0 }),
	/** Whether whoever asks may change it. */
	may: bool(),
	/** When it was saved last, by which a later save is told from this one; 0: a default nobody touched. */
	saved: EpochMs,
	/** `null`: nobody wrote that down, as before 0.16. */
	by: orNull(Changer),
	/**
	 * What a person had left it as before operators changed it, for who may put it back; `null`: it is that, or an
	 * operator made it, or it was kept where whoever asks can't look.
	 */
	before: orNull(obj({ role: Role, at: RolePlace })),
	/** The marks of what it said earlier (`markOf`), the last ones: an agent may have one of those. */
	past: arr(str()),
	/** Whether it was deleted: it can be put back. Only told to who may. */
	gone: bool(),
});
export type SeenRole = Static<typeof SeenRole>;

/**
 * The roles of a place, the nearest first, and where whoever asks may keep new ones. `away`: a default is gone, and they may bring it back. `protocols`:
 * the default protocols nobody deleted or changed, for who may not open the library. */
export const RolesHere = obj({ roles: arr(SeenRole), may: arr(OwnPlace), away: bool(), protocols: arr(Id) });
export type RolesHere = Static<typeof RolesHere>;

/** What is said of a role as it is saved. */
export const Written = obj({ name: Name, brief: Brief, operator: bool() });
export type Written = Static<typeof Written>;

/** A role to save. */
export const Saving = obj({
	/** Which one it is; left out: a new one. */
	id: opt(Id),
	/** As who saves it saw it last (`SeenRole.saved`): refused where somebody saved it since. */
	seen: opt(EpochMs),
	role: Written,
	/** Where it is kept from then on; `outer` and `kurowire`: where it is. */
	to: RolePlace,
	/** Whether new agents start with it, instead of the one that did in that place; left out: that stays as it is. */
	first: opt(bool()),
});
export type Saving = Static<typeof Saving>;
