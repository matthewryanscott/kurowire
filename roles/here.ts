// The roles that count somewhere: a project's own, those of one around it, the global ones and the defaults; and which of
// them a name means there. Pure: the server, the page and the tools read them alike.

import type { KindName, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { folded, freeName } from "../board/names.ts";
import { type DefaultRow, defaultsOf } from "../defaults.ts";
import { NAME_MAX, type Role, type RolePlace } from "../shapes.ts";
import type { Changer, OwnPlace, RolesHere, SeenRole } from "./kept.ts";

/** The nearest first: of two of one name the nearer counts. */
export const PLACES = ["project", "outer", "global", "kurowire"] as const satisfies readonly RolePlace[];

/** A role as it is stored, in the library `library`. */
export interface StoredRole {
	readonly id: string;
	readonly library: string;
	readonly saved: SeenRole["saved"];
	readonly gone: boolean;
	readonly by: Changer | null;
	readonly role: Role;
	readonly before: { readonly role: Role; readonly library: string } | null;
	readonly past: string[];
}

/** What somebody may open at a place, by its id, as Pi says it (`Gives`): how far above it is, and what they may do. */
export type Answers = Readonly<
	Record<string, { readonly kind: KindName; readonly ticks: readonly string[]; readonly depth: number }>
>;

/** Who asks, and where: what tells them which libraries there are for them. */
export interface View {
	readonly answers: Answers;
	/** The kind of a library. */
	readonly kind: string;
	/** The one every project has, Pi's own; `""`: it isn't made yet. */
	readonly global: string;
	/** The project that is asked about, and how far above whoever asks it is: an agent asks from its session. */
	readonly place: WorkspaceId;
	readonly below: number;
}

const answerFor = ({ answers }: View, id: string) => (Object.hasOwn(answers, id) ? answers[id] : undefined);

/** Where library `id` is; `undefined`: who asks has nothing of it. */
function placeOf(view: View, id: string): RolePlace | undefined {
	const answer = answerFor(view, id);
	if (answer === undefined || answer.kind !== view.kind) {
		return undefined;
	}
	if (id === view.global || answer.depth === answerFor(view, view.global)?.depth) {
		return "global";
	}
	return answer.depth <= view.below ? "project" : "outer";
}

/** Where who asks may keep a role of their own. In a project without a library, who may make things there makes it. */
function mayKeep(view: View): OwnPlace[] {
	const isMine = (id: string) => answerFor(view, id)?.ticks.includes("edit") === true;
	const own = Object.keys(view.answers).filter((id) => placeOf(view, id) === "project");
	const isGlobal = answerFor(view, view.global)?.depth === view.below;
	const makes = answerFor(view, view.place)?.ticks.includes("make") === true;
	const project = !isGlobal && (own.length === 0 ? makes : own.some(isMine));
	return [...(project ? (["project"] as const) : []), ...(isMine(view.global) ? (["global"] as const) : [])];
}

/** The defaults, for who may change them where `may`: those that are gone are told to them alone. */
function defaultRoles(rows: readonly DefaultRow[], may: boolean, first: string | undefined): SeenRole[] {
	return defaultsOf("role", rows).all.flatMap(({ one, row }): SeenRole[] => {
		const gone = row?.gone === true;
		const before = row?.before ?? null;
		const was = before && (before.role ?? defaultsOf("role", []).all.find((each) => each.one.id === one.id)?.one);
		return gone && !may
			? []
			: [
					{
						...one,
						...{ at: "kurowire", above: 0, may, gone, first: !gone && one.id === first },
						saved: row?.saved ?? (0 as SeenRole["saved"]),
						by: row?.by ?? null,
						before: was && may ? { role: was, at: "kurowire" } : null,
						past: row?.past ?? [],
					},
				];
	});
}

/** In the order they are listed: by place, the nearest first, by name, and of two alike the one saved last. */
const inOrder = (a: SeenRole, b: SeenRole) =>
	PLACES.indexOf(a.at) - PLACES.indexOf(b.at) ||
	a.above - b.above ||
	a.name.localeCompare(b.name, undefined, { numeric: true }) ||
	b.saved - a.saved;

/** The role new agents start with, of those of a library. */
export interface Marked {
	readonly library: string;
	readonly role: string;
}

/** What there is for whoever `view` is of, of all that is stored. */
export function rolesHere(
	rows: readonly StoredRole[],
	defaults: readonly DefaultRow[],
	firsts: readonly Marked[],
	view: View,
): RolesHere {
	const firstIn = (library: string) => firsts.find((each) => each.library === library)?.role;
	const seen = rows.flatMap(({ library, saved, gone, by, role, before, past }): SeenRole[] => {
		const at = placeOf(view, library);
		const may = answerFor(view, library)?.ticks.includes("edit") === true;
		if (at === undefined || (gone && !may)) {
			return [];
		}
		// It may be of a project they can't open: told to who can put it back there, and to nobody else.
		const was = before === null || !may ? undefined : placeOf(view, before.library);
		const left = before === null || was === undefined ? null : { role: before.role, at: was };
		const above = Math.max(0, (answerFor(view, library)?.depth ?? 0) - view.below);
		const first = !gone && firstIn(library) === role.id;
		return [{ ...role, at, above, may, first, saved, by, before: left, past, gone }];
	});
	const may = answerFor(view, view.global)?.ticks.includes("edit") === true;
	return {
		roles: [...seen.toSorted(inOrder), ...defaultRoles(defaults, may, firstIn(view.global))],
		may: mayKeep(view),
		away: may && defaultsOf("role", defaults).away,
		protocols: defaultsOf("protocol", defaults).all.flatMap(({ one, row }) =>
			row === undefined || (!row.gone && row.protocol === null) ? [one.id] : [],
		),
	};
}

/** The one of `roles` a name means, however it is written: the nearest there is. They come in the order of `rolesHere`. */
export const named = <T extends { readonly name: string; readonly gone: boolean }>(name: string, roles: readonly T[]) =>
	roles.find((role) => !role.gone && folded(role.name) === folded(name));

/** The role a new agent starts with, of the nearest place where one is marked: by its name, so one's own of that name goes first. */
export const firstOf = (roles: readonly SeenRole[]): SeenRole | undefined => {
	const marked = roles.find(({ first }) => first);
	return marked && named(marked.name, roles);
};

/** The one of `roles` that is marked where one kept in `to` would be: the defaults are every project's, as global ones. */
export const markedIn = (to: RolePlace, roles: readonly SeenRole[]): SeenRole | undefined => {
	const isEverywhere = (at: RolePlace) => at === "global" || at === "kurowire";
	return roles.find(({ at, first }) => first && (at === to || (isEverywhere(at) && isEverywhere(to))));
};

/** Those a name means: of several of one name the nearest. */
export const counting = (roles: readonly SeenRole[]): SeenRole[] =>
	roles.filter((role) => named(role.name, roles) === role);

/** What stands behind a name that is taken: a number. */
const NUMBERED = 4;
/** `name`, or where one of `taken` has it that with a number, no longer than a name may be. */
export function freeRoleName(taken: readonly string[], name: string): string {
	const free = freeName(taken, name);
	const short = name.slice(0, NAME_MAX - NUMBERED).trim();
	return free.length <= NAME_MAX ? free : freeName([...taken, short], short);
}

/** The first sentence of a text, and what words are apart by. */
const SENTENCE = /^.*?[.!?](?=\s|$)/su;
const SPACES = /\s+/u;
/** What a role is for, as its text begins. */
export function gist({ brief, operator }: Pick<Role, "brief" | "operator">): string {
	const words = brief.trim();
	if (words === "") {
		return operator ? "Can spawn agents and arrange the grid" : "It says nothing yet";
	}
	return SENTENCE.exec(words)?.[0] ?? words;
}

/** How well `query` finds `role`, the least the best: by the start of its name, by a word in it, by any of it, by what it says. */
function fitOf(role: Pick<Role, "name" | "brief">, query: string): number | undefined {
	const [wanted, name] = [folded(query), folded(role.name)];
	const fits = [
		name.startsWith(wanted),
		name.split(SPACES).some((word) => word.startsWith(wanted)),
		name.includes(wanted),
		folded(role.brief).includes(wanted),
	];
	const at = fits.indexOf(true);
	return at === -1 ? undefined : at;
}

/** How a role fits whose name doesn't have what one looks for, only what it says. */
const BY_TEXT = 3;

/** Those of `roles` that `query` finds, in the order they have, and the one whose name it fits best. */
export function search(roles: readonly SeenRole[], query: string) {
	const fits = new Map(roles.map((role) => [role, fitOf(role, query)]));
	const found = roles.filter((role) => fits.get(role) !== undefined);
	const fitting = found.filter((role) => fits.get(role) !== BY_TEXT);
	const [best] = fitting.toSorted((a, b) => (fits.get(a) ?? 0) - (fits.get(b) ?? 0));
	return { found, best };
}

/** Any two numbers without a factor in common, whose product is still exact; and in how many letters a mark is written. */
const SPREAD = { by: 131, below: 35_184_372_088_777, letters: 36 };
/** Tells one text of a role from another, without saying it: what an agent has may be what its role said earlier. */
export function markOf(text: string): string {
	let mark = text.length;
	for (const letter of text) {
		mark = (mark * SPREAD.by + (letter.codePointAt(0) ?? 0)) % SPREAD.below;
	}
	return mark.toString(SPREAD.letters);
}
