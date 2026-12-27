// How a test saves roles past the page: as a person does it, at a place, and what there is for them.
import { BACKGROUND_CONTEXT as context, until, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type PagePerson, within } from "@earendil-works/pi-roam/v1/testing";
import { Roles } from "../contract.ts";
import type { RolesHere, Saving, SeenRole } from "../roles/kept.ts";
import type { Root } from "../root.ts";
import { sure } from "../sure.ts";
import type { World } from "./kit.ts";

type Link = World["link"];
interface At {
	/** Who asks; left out: the owner. */
	readonly link?: Link;
	/** Where; left out: the project. */
	readonly place?: WorkspaceId;
}

export function rolesIn(of: () => World) {
	const at = <T>(
		{ link = of().link, place = of().home }: At,
		fn: (roles: Awaited<ReturnType<typeof get>>, ctx: Root) => Promise<T>,
	) => link.root(async (ctx) => fn(await get(place, ctx), ctx), context);
	const get = (place: WorkspaceId, ctx: Root) => ctx.get(Roles, { place });
	/** What there is, once it is `done`. */
	const here = (done: (here: RolesHere) => boolean = () => true, who: At = {}): Promise<RolesHere> =>
		at(who, (roles, ctx) => until(sure(roles.here), done, within("the roles", ctx)));
	/** The role named `name` that isn't Kurowire's, once it is there. */
	const one = async (
		name: string,
		who: At = {},
		done: (role: SeenRole) => boolean = () => true,
	): Promise<SeenRole> => {
		const isIt = (role: SeenRole) => role.name === name && role.at !== "kurowire" && done(role);
		return sure((await here(({ roles }) => roles.some(isIt), who)).roles.find(isIt));
	};
	/** Saves a role: a new one of the project, if nothing else is said. */
	const save = (
		role: Partial<Saving["role"]> & { readonly name: string },
		more: Omit<Partial<Saving>, "role"> = {},
		who: At = {},
	) =>
		at(who, async (roles, ctx) => {
			const whole = { brief: "", operator: false, ...role };
			return (await roles.saveRole({ to: "project", ...more, role: whole }, ctx)).id;
		});
	const remove = (id: string, who: At = {}) => at(who, (roles, ctx) => roles.removeRole({ id }, ctx));
	const putBack = (id: string, who: At = {}) => at(who, (roles, ctx) => roles.putBackRole({ id }, ctx));
	/** As lists show them: name, where it is kept, what it says. */
	const listed = (all: readonly SeenRole[]) =>
		all
			.filter(({ at: where, gone }) => where !== "kurowire" && !gone)
			.map(({ name, at: where, brief }) => [name, where, brief]);
	return { here, one, save, remove, putBack, listed };
}

/** Another person on the server, with `role` in the project. */
export async function joins(w: World, someone: PagePerson, role: "editor" | "viewer"): Promise<Link> {
	await w.share({ kind: "person", person: someone.person }, role);
	return w.t.client(someone, context);
}
