// What is written in roles and not saved yet. Each role has its own, and so has each new one that was begun, until it is
// saved or thrown away on purpose: it is kept in this tab for the place it is of, as nothing asks before one leaves a page.

import { useEffect, useState, useSyncExternalStore } from "react";
import { keyOf } from "../kept.ts";
import { Signal } from "../stores/signal.ts";
import { newKey } from "../words.ts";
import type { RolesHeld } from "./held.ts";
import type { Saving, SeenRole, Written } from "./kept.ts";

export interface Draft {
	readonly written: Written;
	readonly to: Saving["to"];
	/** What was saved as one began to write (`SeenRole.saved`); `undefined`: a new one. */
	readonly seen?: SeenRole["saved"] | undefined;
	/** Whether it is what the role was before an operator changed it. */
	readonly isBack?: boolean;
}
type All = Readonly<Record<string, Draft>>;

/** What a role that was begun goes by until it is saved. */
let begun = 0;
const newId = () => {
	begun += 1;
	return `new-${newKey()}-${begun}`;
};
export const isNew = (id: string) => id.startsWith("new-");

const NONE: All = {};
const nameOf = (place: string) => keyOf(`roles.${place}`);

/** What is written at each place. */
class DraftStore extends Signal {
	readonly #all = new Map<string, All>();

	readonly of = (place: string): All => {
		const known = this.#all.get(place);
		if (known !== undefined) {
			return known;
		}
		let read = NONE;
		try {
			read = JSON.parse(sessionStorage.getItem(nameOf(place)) ?? "{}") as All;
		} catch {
			// A closed storage: what is written holds until the page is loaded again.
		}
		this.#all.set(place, read);
		return read;
	};

	keep(place: string, all: All): void {
		this.#all.set(place, all);
		try {
			sessionStorage.setItem(nameOf(place), JSON.stringify(all));
		} catch {
			// As above.
		}
		this.tell();
	}
}
const store = new DraftStore();

/** Where `role` is kept, as one says it to keep it there. */
const keptAt = ({ at: where }: Pick<SeenRole, "at">, { may }: RolesHeld): Saving["to"] =>
	where === "kurowire" ? (may[0] ?? "project") : where;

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
});

const isSame = (a: Draft, b: Draft) =>
	a.to === b.to &&
	a.written.name === b.written.name &&
	a.written.brief === b.written.brief &&
	a.written.operator === b.written.operator;

/** What the roles open at. */
export interface Start {
	/** The role's id; `undefined`: whichever comes first, or a new one that says `draft`. */
	readonly id: string | undefined;
	/** What is to be written in it. It is there where it comes from too, until one writes on. */
	readonly draft?: Draft | undefined;
}
/** To open at a new role that says `draft`. */
export const startNew = (draft: Draft): Start => ({ id: newId(), draft });

export interface Drafts {
	readonly of: All;
	/** The names of those with something written that isn't saved: not what only came along, and is still where it was. */
	readonly unsaved: () => readonly string[];
	readonly write: (id: string, draft: Draft) => void;
	/** Begins a new role that says `draft`; its id. */
	readonly begin: (draft: Draft) => string;
	readonly drop: (id: string) => void;
	readonly dropAll: () => void;
}

export function useDrafts(roles: RolesHeld, start?: Start): Drafts {
	const { place } = roles;
	const all = useSyncExternalStore(store.subscribe, () => store.of(place));
	const [given, setGiven] = useState(start?.draft === undefined ? undefined : start);
	const id = given?.id;
	useEffect(() => {
		// Something else is written in that role already: it goes on as a new one, beside what came along.
		if (id !== undefined && store.of(place)[id] !== undefined) {
			const { [id]: before, ...rest } = store.of(place);
			store.keep(place, before === undefined ? rest : { ...rest, [newId()]: { ...before, seen: undefined } });
		}
	}, [id, place]);
	const isGiven = (of: string) => given !== undefined && of === id;
	const drop = (of: string) => {
		const { [of]: _gone, ...rest } = store.of(place);
		store.keep(place, rest);
		if (isGiven(of)) {
			setGiven(undefined);
		}
	};
	const write = (of: string, draft: Draft) => {
		const saved = roles.all.find((role) => role.id === of);
		// Written back to what is saved, there is nothing to save.
		if (saved !== undefined && draft.seen === saved.saved && isSame(draft, asSaved(saved, roles))) {
			drop(of);
			return;
		}
		store.keep(place, { ...store.of(place), [of]: draft });
		if (isGiven(of)) {
			setGiven(undefined);
		}
	};
	const unsaved = () =>
		Object.values(store.of(place))
			.map(({ written }) => written)
			.filter(({ name, brief }) => `${name}${brief}`.trim() !== "")
			.map(({ name }) => name.trim());
	return {
		of: given?.draft === undefined || id === undefined ? all : { ...all, [id]: given.draft },
		unsaved,
		write,
		begin: (draft) => {
			const its = newId();
			write(its, draft);
			return its;
		},
		drop,
		dropAll: () => store.keep(place, NONE),
	};
}
