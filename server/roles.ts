// The roles of a place, live for whoever looks at them, and what a person does with them; what an operator does with
// roles on its grid; and the roles saved before 0.16, brought to where they are kept now.

import {
	allow,
	callerKeyOf,
	constant,
	contribute,
	deny,
	invalid,
	reportError,
	type Static,
	until,
	type Watchable,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { Gives, OneThing, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import { agentOf } from "../board.ts";
import { LibraryKind, Roles } from "../contract.ts";
import { DEFAULTS_MAX, DefaultStore } from "../default-store.ts";
import { FirstRoles, MARKS_MAX } from "../first-roles.ts";
import { changeable, handOf, putBackRole, removeRole, saveRole, setDefaults, viewOf } from "../ops/roles.ts";
import { placeOfPi } from "../ops/site.ts";
import { kurowirePlugin } from "../plugin.ts";
import { ROLES_MAX, RoleStore } from "../role-store.ts";
import { counting, gist, named, rolesHere } from "../roles/here.ts";
import type { OwnPlace, RolesHere, SeenRole } from "../roles/kept.ts";
import type { PluginHost, Root } from "../root.ts";
import type { RoleChange, WhichRole } from "../seen.ts";
import { sure } from "../sure.ts";
import { sponsorOf } from "./callers.ts";
import type { Calls, Members, Served } from "./calls.ts";

/** The roles there are for whoever asks at `workspace`, as they change; `place`: the project it is, left out for a session in one. */
export function rolesLive(
	{ self, caller, workspace }: Pick<Served, "self" | "caller" | "workspace">,
	place?: WorkspaceId,
): Watchable<RolesHere> {
	const rows = self.liveQuery(self.get(RoleStore, {}).roles.all, {}, { first: ROLES_MAX });
	const defaults = self.liveQuery(self.get(DefaultStore, {}).rows.all, {}, { first: DEFAULTS_MAX });
	const marks = self.liveQuery(self.get(FirstRoles, {}).marks.all, {}, { first: MARKS_MAX });
	const { answers } = self.get(Gives, { workspace, callerKey: callerKeyOf(caller) });
	const { thing } = self.get(OneThing, { kind: LibraryKind.name });
	return self.derive(
		[rows, defaults, marks, answers, thing],
		([{ rows: all }, { rows: done }, { rows: firsts }, given, global]) =>
			rolesHere(all, done, firsts, viewOf(given, global, { workspace, place: place ?? ("" as WorkspaceId) })),
	);
}

export function serveRoles(host: PluginHost): void {
	host.serve(
		Roles,
		({ place }, principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			// Nobody else is let in (`admit`).
			const caller = {
				kind: "person",
				person: principal.kind === "person" ? principal.person : ("" as never),
			} as const;
			/** Does `change` for the person who calls, with what they may do in Pi and as who they are. */
			const forPerson = <T>(
				ctx: Root,
				change: (hand: Awaited<ReturnType<typeof handOf>>, root: Root) => Promise<T>,
			) =>
				runAsServer(
					runtime.value.host,
					async (root) => change(await handOf({ sponsor: sponsorOf(caller), operator: null }, root), root),
					ctx,
				);
			return {
				here: rolesLive({ self, caller, workspace: place }, place),
				saveRole: (saving, ctx) =>
					forPerson(ctx, async (hand, root) => ({ id: await saveRole(hand, place, saving, root) })),
				removeRole: (which, ctx) =>
					forPerson(ctx, async (hand, root) => {
						await removeRole(hand, place, which, root);
						return null;
					}),
				putBackRole: ({ id }, ctx) =>
					forPerson(ctx, async (hand, root) => ({ name: (await putBackRole(hand, place, id, root)).name })),
				removeDefaults: (_none, ctx) =>
					forPerson(ctx, async (hand, root) => {
						await setDefaults(hand, place, "gone", root);
						return null;
					}),
				bringDefaults: (_none, ctx) =>
					forPerson(ctx, async (hand, root) => {
						await setDefaults(hand, place, "there", root);
						return null;
					}),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("kurowire: for a person only")),
		},
	);
	contribute(host, kurowirePlugin.id("old-roles"), (self) => {
		const runtime = self.registry(ServerRuntime);
		self.onLive(async (ctx) => {
			await runAsServer(runtime.value.host, bringOldRoles, ctx).catch((error) => {
				if (ctx.abortSignal?.aborted !== true) {
					reportError("kurowire: bringing over the roles of an earlier version", error, ctx);
				}
			});
		});
	});
}

/** Brings the roles saved before 0.16 to where they are kept now. There they are cleared: what goes later stays gone. */
async function bringOldRoles(root: Root): Promise<void> {
	const { thing } = await root.get(OneThing, { kind: LibraryKind.name });
	const id = await until(thing, (made) => made !== "", root);
	const library = await root.get(LibraryKind.contract, { workspace: await placeOfPi(root), thing: id as never });
	const old = sure(withTicks(library, "bring"));
	const roles = await until(old.oldRoles, () => true, root);
	if (roles.length > 0) {
		await (await root.get(RoleStore, {})).bring({ library: id, roles }, root);
		await old.clearOldRoles({}, root);
	}
}

/** The most letters of a role's text that a list of them all has: the start says what it is for. */
const SHORT = 200;

/** `role` as an agent is told of it. */
const told = (role: SeenRole, whole: boolean, mine: ReadonlySet<string>) => ({
	name: role.name,
	from: role.at,
	operator: role.operator,
	first: role.first,
	brief: whole ? role.brief : gist(role).slice(0, SHORT),
	changed: role.by === null ? "" : `${changerWords(role)}, ${new Date(role.saved).toISOString()}`,
	mayChange: mine.has(role.id),
});
const changerWords = ({ by }: SeenRole) => (by?.kind === "operator" ? `${by.name}, an operator` : (by?.name ?? ""));

/** What an operator says of a role, in whole: what it leaves out stays as it is in `was`. */
function wanted(was: SeenRole | undefined, { role, name, brief, operator, keep, first }: Change) {
	// A default is every project's: kept in one place it is a role of that place's own, beside it.
	const isIt = was !== undefined && !(was.at === "kurowire" && keep !== undefined);
	return {
		role: {
			name: name ?? was?.name ?? role,
			brief: brief ?? was?.brief ?? "",
			operator: operator ?? was?.operator ?? false,
		},
		to: keep ?? was?.at ?? "project",
		// Kept somewhere else, it is what new agents start with there.
		...(first === undefined && !(isIt && was.first && keep !== undefined) ? {} : { first: first ?? true }),
		...(isIt ? { id: was.id, seen: was.saved } : {}),
	};
}
type Change = Static<typeof RoleChange>;

/** What was done to `was` by saving it. */
function didTo(was: SeenRole | undefined, keep: OwnPlace | undefined): "made" | "copied" | "changed" {
	if (was === undefined) {
		return "made";
	}
	return was.at === "kurowire" && keep !== undefined ? "copied" : "changed";
}

export const roleCalls = ({ caller, onGrid, asked, rolesIn }: Calls) => {
	/** The role an operator means by its name: the nearest, or the one kept in `of`. */
	const meant = (roles: readonly SeenRole[], name: string, of: OwnPlace | undefined): SeenRole | undefined =>
		named(name, of === undefined ? roles : roles.filter(({ at }) => at === of));
	return {
		roles: ({ names }, ctx) =>
			onGrid(ctx, async (site, board) => {
				const { roles } = await rolesIn(site, board);
				// An operator does what whom it acts for may do.
				const party = agentOf(board, caller.kind === "agent" ? caller.session : "")?.sponsor ?? sponsorOf(caller);
				const mine = await changeable(party, site.place, site.root);
				if (names === undefined) {
					return counting(roles).map((role) => told(role, false, mine));
				}
				const those = names.map((name) => named(name, roles)).filter((role) => role !== undefined);
				return [...new Set(those)].map((role) => told(role, true, mine));
			}),
		saveRole: (change, ctx) =>
			asked(ctx, async (site, actor, board) => {
				const { roles } = await rolesIn(site, board);
				const was = meant(roles, change.role, change.of);
				const isWritten = change.brief !== undefined || change.operator === true;
				if (was === undefined && (change.of !== undefined || !isWritten)) {
					throw noRole(roles, change, " To make it, give its brief, and leave `of` out");
				}
				const saving = wanted(was, change);
				await saveRole(await handOf(actor, site.root), site.place, saving, site.root);
				return { role: saving.role.name, from: saving.to, did: didTo(was, change.keep) };
			}),
		deleteRole: (which, ctx) =>
			asked(ctx, async (site, actor, board) => {
				const { roles } = await rolesIn(site, board);
				const was = meant(roles, which.role, which.of);
				if (was === undefined) {
					throw noRole(roles, which, "");
				}
				await removeRole(await handOf(actor, site.root), site.place, { id: was.id, seen: was.saved }, site.root);
				const next = named(
					was.name,
					roles.filter((each) => each !== was),
				);
				return { instead: next === undefined ? "" : next.at };
			}),
	} satisfies Partial<Members>;
};

const AMONG: Readonly<Record<OwnPlace, string>> = { project: " in this project", global: " among the global ones" };
/** Says that there is no such role, which there are, and what to do. */
function noRole(roles: readonly SeenRole[], { role, of }: Static<typeof WhichRole>, more: string) {
	const all = counting(roles).map(({ name }) => name);
	const where = of === undefined ? "" : AMONG[of];
	return invalid(
		"args",
		`kurowire: there is no role named ${role}${where}. There are: ${all.join(", ") || "none"}.${more}`,
	);
}
