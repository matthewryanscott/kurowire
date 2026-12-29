// A library on the server: the protocols saved in this Pi, beside those that come with Kurowire, and how a grid reads and
// adds to them. What was done to the latter is in `default-store.ts`. The roles of a library are kept beside it (`role-store.ts`), and go with it.

import { arr, forbidden, invalid, obj, type Reference, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, thingServer } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import { folded } from "../board/names.ts";
import { LibraryKind } from "../contract.ts";
import { DEFAULTS_MAX, DefaultStore } from "../default-store.ts";
import { defaultsOf, protocolsWith } from "../defaults.ts";
import { FirstRoles } from "../first-roles.ts";
import { isBuiltIn, PROTOCOLS } from "../library.ts";
import { placeOfPi } from "../ops/site.ts";
import { kurowirePlugin } from "../plugin.ts";
import { RoleStore } from "../role-store.ts";
import type { PluginHost, Root } from "../root.ts";
import { Protocol, Role, type Sponsor } from "../shapes.ts";
import { checkKeeps } from "./callers.ts";

/**
 * Version 2: a protocol's agents may say what they run on. Version 3: its cells, where they are and what they are for.
 * Version 4: its notes, who sees them. Version 5: whether one grows with its text. Version 6: which stand on one card, and their tints.
 */
const Saved = kurowirePlugin.thingValue(LibraryKind, "saved", {
	version: 6,
	schema: obj({ roles: arr(Role), protocols: arr(Protocol) }),
	empty: { roles: [], protocols: [] },
	migrate: (old) => old as { roles: Role[]; protocols: Protocol[] },
});

/** `list` with `one`, in the place of an earlier one with its id. */
const put = <T extends { readonly id: string }>(list: readonly T[], one: T): T[] =>
	list.some((each) => each.id === one.id) ? list.map((each) => (each.id === one.id ? one : each)) : [...list, one];

const without = <T extends { readonly id: string }>(list: readonly T[], id: string): T[] =>
	list.filter((each) => each.id !== id);

type Defaults = Reference<typeof DefaultStore>;

export function serveLibrary(host: PluginHost): void {
	thingServer(host, LibraryKind, {
		values: [Saved],
		deleted: async (library, ctx) => {
			await (await ctx.get(RoleStore, {})).drop({ library }, ctx);
			await (await ctx.get(FirstRoles, {})).drop({ library }, ctx);
		},
		implement: ({ thing, self }) => {
			const saved = Saved.at(self, thing);
			const defaults = self.liveQuery(self.get(DefaultStore, {}).rows.all, {}, { first: DEFAULTS_MAX });
			const runtime = self.registry(ServerRuntime);
			/** Changes the defaults, for who may edit this library. */
			const toDefaults = (ctx: Root, change: (store: Defaults, root: Root) => Promise<unknown>) =>
				runAsServer(
					runtime.value.host,
					async (root) => {
						await change(await root.get(DefaultStore, {}), root);
						return null;
					},
					ctx,
				);
			return {
				protocols: () =>
					self.derive([saved.value, defaults], ([{ protocols }, { rows }]) => protocolsWith(rows, protocols)),
				away: () => self.derive([defaults], ([{ rows }]) => defaultsOf("protocol", rows).away),
				oldRoles: () => self.derive([saved.value], ([{ roles }]) => roles),
				clearOldRoles: (_none, ctx) => saved.update((now) => ({ ...now, roles: [] }), ctx),
				putProtocol: (protocol, ctx) =>
					isBuiltIn(protocol.id)
						? toDefaults(ctx, (store, root) => store.saveProtocol({ protocol }, root))
						: saved.update((now) => ({ ...now, protocols: put(now.protocols, protocol) }), ctx),
				removeProtocol: ({ id }, ctx) =>
					isBuiltIn(id)
						? toDefaults(ctx, (store, root) => store.remove({ kind: "protocol", id, by: null }, root))
						: saved.update((now) => ({ ...now, protocols: without(now.protocols, id) }), ctx),
				removeDefaults: (_none, ctx) =>
					toDefaults(ctx, (store, root) => store.removeAll({ kind: "protocol", by: null }, root)),
				bringDefaults: (_none, ctx) => toDefaults(ctx, (store, root) => store.bring({ kind: "protocol" }, root)),
			};
		},
	});
}

/** The library as a grid uses it. `thing` answers its id now; `""` while this Pi has none yet: then it is what comes along. */
export class Library {
	readonly #thing: () => string;

	constructor(thing: () => string) {
		this.#thing = thing;
	}

	/** The library as whoever `ctx` is of may use it. */
	async #open(pi: WorkspaceId, ctx: Root) {
		return ctx.get(LibraryKind.contract, { workspace: pi, thing: this.#thing() as never });
	}

	async #read(root: Root) {
		return this.#thing() === "" ? undefined : this.#open(await placeOfPi(root), root);
	}

	async protocols(root: Root): Promise<readonly Protocol[]> {
		return (await this.#read(root))?.protocols?.value ?? PROTOCOLS;
	}

	async protocol(id: string, root: Root): Promise<Protocol> {
		const all = await this.protocols(root);
		const found = all.find((each) => each.id === id);
		if (found === undefined) {
			const there = all.map((each) => `${each.id} (${each.name})`).join(", ");
			throw invalid("args", `kurowire: that protocol is gone. There are: ${there || "none"}`);
		}
		return found;
	}

	/** Saves `plan` for the person whose call `ctx` is: who may save in the library is its own to say. */
	async keep(plan: Protocol, ctx: Root, root: Root): Promise<void> {
		await save(await this.#open(await placeOfPi(root), ctx), plan, ctx);
	}

	/** Saves `plan` for an operator. The library is every grid's: whom it works for may add to it, or it may not either. */
	async keepFor(sponsor: Sponsor, plan: Protocol, root: Root): Promise<void> {
		const pi = await placeOfPi(root);
		await checkKeeps(sponsor, pi, root);
		await save(await this.#open(pi, root), plan, root);
	}
}

/** Saves `plan` in `library`; in the place of another of its name only where it has the id of that one. */
async function save(library: Reference<typeof LibraryKind.contract>, plan: Protocol, ctx: Root): Promise<void> {
	const { protocols, putProtocol } = library;
	if (putProtocol === undefined) {
		throw forbidden("kurowire: you may not save in the library");
	}
	const twin = protocols?.value.find(({ name }) => folded(name) === folded(plan.name));
	if (twin !== undefined && twin.id !== plan.id) {
		throw invalid(
			"args",
			`kurowire: there is a protocol named ${plan.name} already; pick another name, or replace it`,
		);
	}
	await putProtocol(plan, ctx);
}
