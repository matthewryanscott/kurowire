// What every call on a grid needs, for one caller: the grid as it is, and the server's own hand, once it is known that the
// caller may. The methods themselves are in the files beside this one, by what they are about.

import type { Caller, ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	OneThing,
	ServerRuntime,
	type ThingImplementArgs,
	type ThingImplementation,
} from "@earendil-works/pi-roam/v1/server";
import { MachineConnections } from "@earendil-works/pi-roam/v1/server/environments";
import { runAsServer } from "../as-server.ts";
import type { Place } from "../board/arranging.ts";
import type { Board } from "../board.ts";
import { agentOf } from "../board.ts";
import { type GridKind, LibraryKind } from "../contract.ts";
import { rolesAt } from "../ops/roles.ts";
import { type Actor, actorKind, type Site } from "../ops/site.ts";
import { named } from "../roles/here.ts";
import type { RolesHere, SeenRole } from "../roles/kept.ts";
import type { Root } from "../root.ts";
import type { Beside } from "../shapes.ts";
import { boardOf, edit } from "../store.ts";
import { actorOf } from "./callers.ts";
import { Eyes } from "./eyes.ts";
import { Library } from "./library.ts";

type Contract = typeof GridKind.contract;
/** A grid's state and methods, as Pi has them served. */
export type Members = ReturnType<ThingImplementation<Contract, never>["implement"]>;
export type Served = ThingImplementArgs<Contract>;

type EyesRef = ReturnType<typeof eyesOf>;
const eyesOf = (self: Served["self"], grid: ThingId) => self.get(Eyes, { grid });

export interface Calls {
	readonly grid: ThingId;
	readonly caller: Caller;
	/** Where the caller holds the grid. */
	readonly workspace: WorkspaceId;
	readonly library: Library;
	/** The roles there are in the grid's project, for the caller. */
	readonly rolesIn: (site: Site, board: Board) => Promise<RolesHere>;
	/** The one of them that `name` means; `undefined`: it is a role of that agent's own. */
	readonly roleNamed: (name: string | undefined, site: Site, board: Board) => Promise<SeenRole | undefined>;
	/** The pages that have the grid open. */
	readonly eyes: EyesRef;
	/** Does `fn` as the server, on the grid as it is now, whoever calls. */
	readonly onGrid: <T>(ctx: Root, fn: (site: Site, board: Board) => Promise<T>) => Promise<T>;
	/** The same, once the caller may change the grid: any person here, or an operator. */
	readonly asked: <T>(ctx: Root, fn: (site: Site, actor: Actor, board: Board) => Promise<T>) => Promise<T>;
	/** As `asked`, for a look that changes nothing: allowed while the grid is frozen, too. */
	readonly looks: Calls["asked"];
	/** As `asked`, for a change of the grid alone. */
	readonly changed: (ctx: Root, change: (board: Board, by: "person" | "operator") => Board) => Promise<null>;
}

export function callsOf({ thing: grid, workspace, caller, self }: Served): Calls {
	const runtime = self.registry(ServerRuntime);
	const connections = self.registry(MachineConnections);
	const { thing: library } = self.get(OneThing, { kind: LibraryKind.name });
	const onGrid: Calls["onGrid"] = (ctx, fn) =>
		runAsServer(
			runtime.value.host,
			async (root) => {
				const { board, place } = await boardOf(grid, root);
				return fn({ grid, place, keep: connections.value, root }, board);
			},
			ctx,
		);
	const asked: Calls["asked"] = (ctx, fn) =>
		onGrid(ctx, (site, board) => fn(site, actorOf(board, caller, workspace), board));
	/** An agent on the grid asks from its session; any other one, and a person, from the project. */
	const rolesIn: Calls["rolesIn"] = ({ place, root }, board) => {
		const isHere = caller.kind === "agent" && agentOf(board, caller.session) !== undefined;
		return rolesAt({ who: caller, workspace: isHere ? workspace : place, place }, root);
	};
	return {
		grid,
		caller,
		workspace,
		rolesIn,
		roleNamed: async (name, site, board) =>
			name === undefined ? undefined : named(name, (await rolesIn(site, board)).roles),
		library: new Library(() => library.value),
		eyes: eyesOf(self, grid),
		onGrid,
		asked,
		looks: (ctx, fn) =>
			onGrid(ctx, (site, board) => {
				const thawed = { ...board, settings: { ...board.settings, frozen: false } };
				return fn(site, actorOf(thawed, caller, workspace), board);
			}),
		changed: (ctx, change) =>
			asked(ctx, async ({ root }, actor) => {
				await edit(grid, (board) => change(board, actorKind(actor)), root);
				return null;
			}),
	};
}

interface Chosen {
	readonly x?: number | undefined;
	readonly y?: number | undefined;
}
/** A spot somebody chose; `undefined`: nobody did. */
export const spotOf = ({ x, y }: Chosen) => (x === undefined || y === undefined ? undefined : { x, y });
/** The same, or beside something. */
export const placeOf = ({ beside, ...at }: Chosen & { readonly beside?: Beside | undefined }): Place | undefined =>
	beside ?? spotOf(at);
