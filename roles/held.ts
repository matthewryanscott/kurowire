// The roles there are at a place, as the page has them, and what a person does with them.

import { BACKGROUND_CONTEXT, PI_WORKSPACE, type Reference, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useHeld, useHost, useLocate, useNames } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { Roles } from "../contract.ts";
import type { AllDefaults } from "../dialogs/defaults.tsx";
import { counting, firstOf } from "./here.ts";
import type { OwnPlace, Saving, SeenRole } from "./kept.ts";

const HERE = ["here"] as const;
const NOWHERE: readonly OwnPlace[] = [];

type Context = Parameters<Parameters<ReturnType<typeof useHost>["root"]>[0]>[0];
type There = Reference<typeof Roles>;

export interface RolesHeld {
	/** The place they are of. */
	readonly place: string;
	/** All there are, the nearest first, those too that a nearer one of the same name stands before. */
	readonly all: readonly SeenRole[];
	/** Those a name means here: what is offered. */
	readonly offered: readonly SeenRole[];
	/** What a new agent starts with; `undefined`: no role. */
	readonly first: SeenRole | undefined;
	/** Those that were deleted lately, which the person may put back. */
	readonly gone: readonly SeenRole[];
	/** Where the person may keep one, the project first. */
	readonly may: readonly OwnPlace[];
	/** What the project is called; `undefined`: this is Global. */
	readonly project: string | undefined;
	/** What the place is called that is so many above this one. */
	readonly placeAbove: (above: number) => string;
	/** Saves a role; its id. */
	readonly save: (saving: Saving) => Promise<string>;
	readonly remove: (role: SeenRole) => Promise<void>;
	/** Puts back a role that was deleted; the name it has then. */
	readonly putBack: (role: SeenRole) => Promise<string>;
	/** Whether what there is is known by now. */
	readonly isReady: boolean;
	/** Whether a default is gone that the person may bring back. */
	readonly away: boolean;
	/** All defaults at once; left out: the person may not change them. */
	readonly defaults: AllDefaults | undefined;
	/** The default protocols that are left as Kurowire has them, by their ids. */
	readonly protocols: readonly string[];
}

export function useRoles(place: WorkspaceId = PI_WORKSPACE): RolesHeld {
	const host = useHost();
	const names = useNames();
	const at = useLocate(useMemo(() => ({ kind: "workspace", workspace: place }) as const, [place]));
	const hold = useHeld(Roles, { place }, HERE);
	const here = hold.kind === "ready" ? hold.held.data.here : undefined;
	const path = at.kind === "ready" ? at.path : undefined;
	return useMemo(() => {
		const roles = here?.roles ?? [];
		const live = roles.filter(({ gone }) => !gone);
		const placeAbove = (above: number): string => {
			const row = path?.at(-1 - above);
			return row === undefined ? "this project" : names.place(row.kind, row.name);
		};
		/** Asks for `call` as the person, of the roles at this place. */
		const asks = <T>(call: (there: There, ctx: Context) => Promise<T>) =>
			host.root(async (ctx) => call(await ctx.get(Roles, { place }), ctx), BACKGROUND_CONTEXT);
		return {
			place,
			all: live,
			offered: counting(live),
			first: firstOf(live),
			gone: roles.filter(({ gone }) => gone).toSorted((a, b) => b.saved - a.saved),
			may: here?.may ?? NOWHERE,
			project: path?.length === 1 || place === PI_WORKSPACE ? undefined : placeAbove(0),
			placeAbove,
			save: async (saving) => (await asks((there, ctx) => there.saveRole(saving, ctx))).id,
			remove: async ({ id, saved }) => {
				await asks((there, ctx) => there.removeRole({ id, seen: saved }, ctx));
			},
			isReady: here !== undefined,
			away: here?.away ?? false,
			protocols: here?.protocols ?? NOWHERE,
			defaults:
				here?.may.includes("global") === true
					? {
							removeAll: () => asks((there, ctx) => there.removeDefaults({}, ctx)),
							bringBack: () => asks((there, ctx) => there.bringDefaults({}, ctx)),
						}
					: undefined,
			putBack: async ({ id }) => (await asks((there, ctx) => there.putBackRole({ id }, ctx))).name,
		};
	}, [here, path, place, host, names]);
}
