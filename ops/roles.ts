// Roles saved, deleted and put back, for a person or for an operator that acts for one: what that person may change in Pi,
// and nothing else. A project gets a library of its own with its first role. The defaults are every project's: who may change
// what is global may change them.

import {
	type Caller,
	callerKeyOf,
	forbidden,
	invalid,
	type ThingId,
	ThingPlace,
	ThingsList,
	until,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { Gives, makeThing, OneThing, People, Things } from "@earendil-works/pi-roam/v1/server";
import { LibraryKind } from "../contract.ts";
import { DEFAULTS_MAX, DefaultStore } from "../default-store.ts";
import { type DefaultRow, OURS } from "../defaults.ts";
import { newId } from "../deliver.ts";
import { FirstRoles, MARKS_MAX, type Mark } from "../first-roles.ts";
import { isBuiltIn } from "../library.ts";
import { kurowirePlugin } from "../plugin.ts";
import { ROLES_MAX, RoleStore } from "../role-store.ts";
import { rolesHere, type View } from "../roles/here.ts";
import type { Changer, RolesHere, Saving } from "../roles/kept.ts";
import type { Root } from "../root.ts";
import { mayMake } from "../server/callers.ts";
import type { Role, Sponsor } from "../shapes.ts";
import { sure } from "../sure.ts";
import { type Actor, placeOfPi } from "./site.ts";

/** Who changes a role: whose rights count for it, and what is written down of them. */
export interface Hand {
	readonly party: Sponsor;
	readonly by: Changer;
}

/** `actor` as one who changes roles: an operator with the rights of whom it acts for. */
export async function handOf({ sponsor, operator }: Pick<Actor, "sponsor" | "operator">, root: Root): Promise<Hand> {
	const name = await nameOf(sponsor, root);
	const by: Changer =
		operator === null ? { kind: "person", name, for: "" } : { kind: "operator", name: operator.name, for: name };
	return { party: sponsor, by };
}

/** What a person is called; `""` for an agent, which has the rights of a session. */
async function nameOf(who: Sponsor, root: Root): Promise<string> {
	return who.kind === "person"
		? ((await (await root.get(People, {})).named({ person: who.person }, root))?.name ?? "")
		: "";
}

/** Pi's own library; `undefined` while there is none yet. */
async function globalLibrary(root: Root): Promise<ThingId | undefined> {
	const id = await until((await root.get(OneThing, { kind: LibraryKind.name })).thing, () => true, root);
	return id === "" ? undefined : id;
}

/** The roles there are at `place` for `who`, who asks from `workspace`: an agent from its session, `below` it. */
export async function rolesAt(
	{ who, workspace, place }: { readonly who: Caller; readonly workspace: WorkspaceId; readonly place: WorkspaceId },
	root: Root,
): Promise<RolesHere> {
	const gives = await root.get(Gives, { workspace, callerKey: callerKeyOf(who) });
	const answers = await until(gives.answers, () => true, root);
	const { items } = await (await root.get(RoleStore, {})).roles.all.page({}, ROLES_MAX, root);
	return rolesHere(
		items,
		await defaultRows(root),
		await firsts(root),
		viewOf(answers, (await globalLibrary(root)) ?? "", { workspace, place }),
	);
}

/** Which roles new agents start with, by library. */
async function firsts(root: Root): Promise<readonly Mark[]> {
	return (await (await root.get(FirstRoles, {})).marks.all.page({}, MARKS_MAX, root)).items;
}

/** What was done to the defaults. */
async function defaultRows(root: Root): Promise<readonly DefaultRow[]> {
	return (await (await root.get(DefaultStore, {})).rows.all.page({}, DEFAULTS_MAX, root)).items;
}

/** What `answers` give of the roles at `place`, to who asks from `workspace`: the project, or a session in it. */
export const viewOf = (
	answers: View["answers"],
	global: string,
	{ workspace, place }: { readonly workspace: WorkspaceId; readonly place: WorkspaceId },
): View => ({ answers, kind: LibraryKind.name, global, place, below: workspace === place ? 0 : 1 });

/** The library that lives at `place`. */
async function libraryIn(place: WorkspaceId, root: Root): Promise<ThingId | undefined> {
	const { list } = await root.get(ThingsList, { workspace: place, kind: LibraryKind.name, from: "here" });
	return (await until(list, () => true, root)).rows[0]?.thing;
}

/** What a project's library is called in Pi's sidebar. */
const LIBRARY_NAME = "Roles";
/** Those that are being made, by their projects: two who save a first role at once get one. */
const making = new Map<string, Promise<ThingId>>();

/** The library of `place`, made with its first role. */
function ownLibrary(place: WorkspaceId, root: Root): Promise<ThingId> {
	const make = async () => {
		const there = await libraryIn(place, root);
		if (there !== undefined) {
			return there;
		}
		const things = await root.get(Things, {});
		const by = { kind: "plugin", plugin: kurowirePlugin.name } as const;
		return (await makeThing(things, LibraryKind, { workspace: place, name: LIBRARY_NAME, input: {}, by }, root))
			.thing;
	};
	const made = (making.get(place) ?? Promise.resolve()).then(make, make);
	making.set(place, made);
	return made.finally(() => {
		if (making.get(place) === made) {
			making.delete(place);
		}
	});
}

const notYours = ({ by }: Hand) =>
	forbidden(
		`kurowire: ${by.kind === "person" ? "" : `${by.for || "whoever you act for"} may not: `}that takes Editor where the role is kept`,
	);

/** Whether `party` may change what is in library `library`, seen from `place`. */
async function mayChange(party: Sponsor, library: ThingId, place: WorkspaceId, root: Root): Promise<boolean> {
	const things = await root.get(Things, {});
	const answer = await things.answerOf({ workspace: place, thing: library, callerKey: callerKeyOf(party) }, root);
	if (answer?.ticks.includes("edit") === true) {
		return true;
	}
	// The library's own Edit is for people. An agent that a grid's operator acts for needs Editor at its place.
	if (party.kind === "person" || answer === null) {
		return false;
	}
	const home = await until((await root.get(ThingPlace, { thing: library })).workspace, () => true, root);
	return mayMake(sure(home), party, root);
}

/** Which of the roles seen from `place` `party` may change, by their ids. */
export async function changeable(party: Sponsor, place: WorkspaceId, root: Root): Promise<ReadonlySet<string>> {
	const { items } = await (await root.get(RoleStore, {})).roles.all.page({}, ROLES_MAX, root);
	const libraries = await Promise.all(
		[...new Set(items.map(({ library }) => library))].map(
			async (library) => [library, await mayChange(party, library, place, root)] as const,
		),
	);
	const mine = new Map(libraries);
	const global = await globalLibrary(root);
	const defaults =
		global !== undefined && (await mayChange(party, global, place, root))
			? [...OURS.role, ...(await defaultRows(root))].map(({ id }) => id)
			: [];
	return new Set([...items.filter(({ library }) => mine.get(library) === true).map(({ id }) => id), ...defaults]);
}

async function checkChange(hand: Hand, library: ThingId, place: WorkspaceId, root: Root): Promise<void> {
	if (!(await mayChange(hand.party, library, place, root))) {
		throw notYours(hand);
	}
}

/** Refuses a change of the defaults to who may change nothing global. */
async function checkDefaults(hand: Hand, place: WorkspaceId, root: Root): Promise<void> {
	const library = await globalLibrary(root);
	if (library === undefined) {
		throw notYours(hand);
	}
	await checkChange(hand, library, place, root);
}

/** The library a role goes to from `from`, where it is one that is there already; refused where `hand` may not keep one there. */
async function libraryFor(
	hand: Hand,
	place: WorkspaceId,
	{ to, from }: { readonly to: Saving["to"]; readonly from: ThingId | undefined },
	root: Root,
): Promise<ThingId> {
	const stays = async () => from;
	const wanted = {
		...{ project: () => libraryIn(place, root), global: () => globalLibrary(root) },
		...{ outer: stays, kurowire: stays },
	};
	const there = await wanted[to]();
	if (there !== undefined) {
		await checkChange(hand, there, place, root);
		return there;
	}
	if (to !== "project" || place === (await placeOfPi(root)) || !(await mayMake(place, hand.party, root))) {
		throw notYours(hand);
	}
	return ownLibrary(place, root);
}

/** Saves a role at `place`, new or in the place of what it was; its id. */
export async function saveRole(hand: Hand, place: WorkspaceId, { id, seen, role, to, first }: Saving, root: Root) {
	const mark = async (where: ThingId, which: string) => {
		if (first !== undefined) {
			await (await root.get(FirstRoles, {})).mark({ library: where, role: which, on: first }, root);
		}
	};
	const past = seen === undefined ? {} : { seen };
	if (id !== undefined && isBuiltIn(id)) {
		await checkDefaults(hand, place, root);
		await (await root.get(DefaultStore, {})).saveRole({ role: { id, ...role }, by: hand.by, ...past }, root);
		await mark(sure(await globalLibrary(root)), id);
		return id;
	}
	const there = await (await root.get(Things, {})).answerOf(
		{ workspace: place, thing: place, callerKey: callerKeyOf(hand.party) },
		root,
	);
	if (there === null) {
		throw notYours(hand);
	}
	const store = await root.get(RoleStore, {});
	const from = id === undefined ? undefined : (await store.read({ id }, root))?.library;
	if (from !== undefined) {
		await checkChange(hand, from, place, root);
	}
	const library = await libraryFor(hand, place, { to, from }, root);
	const its = id ?? `role-${newId()}`;
	const whole: Role = { id: its, ...role };
	await store.save({ id: its, by: hand.by, library, role: whole, isNew: id === undefined, ...past }, root);
	await mark(library, its);
	return its;
}

/** Deletes role `id`. It can be put back. */
export async function removeRole(
	hand: Hand,
	place: WorkspaceId,
	{ id, seen }: Pick<Saving, "seen"> & { readonly id: string },
	root: Root,
): Promise<void> {
	const past = seen === undefined ? {} : { seen };
	if (isBuiltIn(id)) {
		await checkDefaults(hand, place, root);
		await (await root.get(DefaultStore, {})).remove({ kind: "role", id, by: hand.by, ...past }, root);
		return;
	}
	const store = await root.get(RoleStore, {});
	const row = await store.read({ id }, root);
	if (row === null) {
		return;
	}
	await checkChange(hand, row.library, place, root);
	await store.remove({ id, by: hand.by, ...past }, root);
}

/** Puts back role `id`, which was deleted. */
export async function putBackRole(hand: Hand, place: WorkspaceId, id: string, root: Root): Promise<Role> {
	if (isBuiltIn(id)) {
		await checkDefaults(hand, place, root);
		return (await root.get(DefaultStore, {})).putBack({ id, by: hand.by }, root);
	}
	const store = await root.get(RoleStore, {});
	const row = await store.read({ id }, root);
	if (row === null) {
		throw invalid("args", "kurowire: that role isn't among those deleted any more");
	}
	const back = row.before?.library ?? row.library;
	for (const library of new Set([row.library, back])) {
		// biome-ignore lint/performance/noAwaitInLoops: two at most.
		await checkChange(hand, library, place, root);
	}
	return store.putBack({ id, by: hand.by }, root);
}

/** Deletes every default role, those a later version brings too; or brings them back. */
export async function setDefaults(hand: Hand, place: WorkspaceId, are: "gone" | "there", root: Root): Promise<void> {
	await checkDefaults(hand, place, root);
	const store = await root.get(DefaultStore, {});
	await (are === "gone" ? store.removeAll({ kind: "role", by: hand.by }, root) : store.bring({ kind: "role" }, root));
}
