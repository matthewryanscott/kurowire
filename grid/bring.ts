// A session that is there already, brought to a grid: moved to its project where it is in another one, and put on.

import { type SessionId, type ThingId, Workspace, type WorkspaceId, withTicks } from "@earendil-works/pi-roam/v1";
import type { useHost } from "@earendil-works/pi-roam/v1/web";
import { GridKind } from "../contract.ts";
import type { Edit } from "../kurowire.ts";
import { sure } from "../sure.ts";

/** Which session, to which grid, and the place it moves from where that isn't in the grid's project. */
export interface Bringing {
	readonly session: SessionId;
	readonly grid: ThingId;
	readonly workspace: WorkspaceId;
	readonly from: WorkspaceId | undefined;
}
/** What a page calls the server in, as the person. */
type Ctx = Parameters<Parameters<ReturnType<typeof useHost>["root"]>[0]>[0];
export type As = Omit<Parameters<Edit["adopt"]>[0], "session" | "sector"> & { readonly sector: string };

export const NOT_YOURS = "You can look at this grid, not change it";

/** Grid `grid` for a person who may change it. */
export async function editOf({ workspace, grid }: Pick<Bringing, "workspace" | "grid">, ctx: Ctx) {
	const edit = withTicks(await ctx.get(GridKind.contract, { workspace, thing: grid as never }), "edit");
	if (edit === undefined) {
		throw new Error(NOT_YOURS);
	}
	return edit;
}

/** Moves session `session` from one place to another, with what that takes in Pi. */
export async function moveTo(session: SessionId, from: WorkspaceId, to: WorkspaceId, ctx: Ctx): Promise<void> {
	const place = withTicks(await ctx.get(Workspace, { workspace: from }), "move");
	await sure(place).moveWorkspace({ workspace: session as string as WorkspaceId, to }, ctx);
}

/** Brings one as `as` says. All there is to refuse is asked for before it moves, which changes who has access to it. */
export async function bring(which: Bringing, as: As, ctx: Ctx, onMoved: () => void): Promise<void> {
	const { session, workspace, from } = which;
	const edit = await editOf(which, ctx);
	await edit.checkAdopt({ session, sector: as.sector }, ctx);
	if (from !== undefined) {
		await moveTo(session, from, workspace, ctx);
		onMoved();
	}
	await edit.adopt({ session, ...as }, ctx);
}
