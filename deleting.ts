// The grid itself deleted, by Pi's own call: what becomes of who is on it, `server/grid.ts` sees to.

import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { useLinks, useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useKurowire } from "./kurowire.ts";

const NOTHING = [] as const;

/** Deletes the grid shown, and leads to where it was; `undefined`: this person may not. */
export function useDeleteGrid() {
	const { workspace, grid } = useKurowire();
	const place = useWorkspace(workspace, NOTHING);
	const links = useLinks();
	const move = place.kind === "ready" ? place.held.can.move : undefined;
	if (move === undefined) {
		return;
	}
	return async (context: Parameters<typeof move.removeThing>[1]): Promise<void> => {
		await move.removeThing({ thing: grid as ThingId }, context);
		links.open({ kind: "workspace", workspace: workspace as WorkspaceId });
	};
}
