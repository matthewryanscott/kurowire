// What is written in the roles that are open to be changed, and not saved yet: each role has its own, so looking at another
// one loses nothing.

import { useState } from "react";
import type { RolesHeld } from "./held.ts";
import type { Saving, SeenRole, Written } from "./kept.ts";

/** The id of a role that is being made. */
export const NEW = "new";

export interface Draft {
	readonly written: Written;
	readonly to: Saving["to"];
	/** What was saved as one began to write (`SeenRole.saved`); `undefined`: a new one. */
	readonly seen: SeenRole["saved"] | undefined;
	/** Whether it is what the role was before an operator changed it. */
	readonly isBack?: boolean;
}

/** Where `role` is kept, as one says it to keep it there. */
export const keptAt = ({ at }: Pick<SeenRole, "at">, { may }: RolesHeld): Saving["to"] =>
	at === "kurowire" ? (may[0] ?? "project") : at;

/** `role` as it is saved, to be written on. */
export const asSaved = (role: SeenRole, roles: RolesHeld): Draft => ({
	written: { name: role.name, brief: role.brief, operator: role.operator },
	to: keptAt(role, roles),
	seen: role.saved,
});

/** A new role that says `written` so far. */
export const asNew = (
	written: Partial<Written>,
	{ may }: RolesHeld,
	to: Saving["to"] = may[0] ?? "project",
): Draft => ({
	written: { name: "", brief: "", operator: false, ...written },
	to,
	seen: undefined,
});

const isSame = (a: Draft, b: Draft) =>
	a.to === b.to &&
	a.written.name === b.written.name &&
	a.written.brief === b.written.brief &&
	a.written.operator === b.written.operator;

/** What the roles open at. */
export interface Start {
	/** The role's id, or `NEW`. */
	readonly id: string | undefined;
	/** What is written in it already, and not saved. */
	readonly draft?: Draft | undefined;
}

export interface Drafts {
	readonly of: Readonly<Record<string, Draft>>;
	/** The names of those one wrote in here: what was written before is still where it came from. */
	readonly unsaved: readonly string[];
	readonly write: (id: string, draft: Draft) => void;
	readonly drop: (id: string) => void;
}

export function useDrafts(roles: RolesHeld, { id: first = NEW, draft: given }: Start = { id: undefined }): Drafts {
	const [drafts, setDrafts] = useState<Readonly<Record<string, Draft>>>(given === undefined ? {} : { [first]: given });
	const drop = (id: string) => setDrafts(({ [id]: _gone, ...rest }) => rest);
	return {
		of: drafts,
		unsaved: Object.values(drafts)
			.filter((draft) => draft !== given)
			.map(({ written }) => written.name),
		drop,
		write: (id, draft) => {
			const saved = roles.all.find((role) => role.id === id);
			// Written back to what is saved, there is nothing to save.
			if (saved !== undefined && draft.seen === saved.saved && isSame(draft, asSaved(saved, roles))) {
				drop(id);
			} else {
				setDrafts((now) => ({ ...now, [id]: draft }));
			}
		},
	};
}
