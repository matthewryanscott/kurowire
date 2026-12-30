// Follows how every agent on the grid does into the statuses. The project's own list of its sessions says it for all of
// them, the one Pi's sidebar reads too: with hundreds that is one question and not one for each. Who isn't on it, as one
// that was archived or moved elsewhere, is asked for by itself.

import type { SessionId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect, useMemo } from "react";
import type { Standing } from "../stores/statuses.ts";
import type { Scene } from "./scene.ts";

type Stores = Pick<Scene, "awake" | "live" | "statuses">;

/** What Pi says of a session, on its project's list as on its own page. */
interface Activity {
	readonly attention: string;
	readonly touchedAt: number;
	readonly summary: unknown;
}

const LIST = ["children"] as const;
const ACTIVITY = ["activity"] as const;

/** Draws nothing. */
export function Watches({
	ids,
	workspace,
	scene,
}: {
	readonly ids: readonly SessionId[];
	readonly workspace: WorkspaceId;
	readonly scene: Stores;
}) {
	const hold = useWorkspace(workspace, LIST);
	const rows = hold.kind === "ready" ? hold.held.data.children.rows : undefined;
	const listed = useMemo(() => {
		const those = new Map<string, Activity>();
		for (const { workspace: id, presence } of rows ?? []) {
			if (presence.kind === "present") {
				those.set(id, presence);
			}
		}
		return those;
	}, [rows]);
	useEffect(() => {
		for (const id of ids) {
			const activity = listed.get(id);
			if (activity !== undefined) {
				say(scene, id, activity);
			}
		}
	}, [ids, listed, scene]);
	return hold.kind === "loading"
		? null
		: ids.filter((id) => !listed.has(id)).map((id) => <Watch id={id} key={id} scene={scene} />);
}

/** Follows one agent by its own session. */
const Watch = memo(function WatchView({ id, scene }: { readonly id: SessionId; readonly scene: Stores }) {
	const hold = useWorkspace(id, ACTIVITY);
	const activity = hold.kind === "ready" ? hold.held.data.activity : undefined;
	const isOut = hold.kind === "failed" || hold.kind === "unavailable";
	useEffect(() => {
		if (activity !== undefined) {
			say(scene, id, activity);
		} else if (isOut && !scene.statuses.knows(id)) {
			// One whose session can't be read is new as far as anybody knows, and nothing waits for it.
			say(scene, id, { attention: "none", touchedAt: 0, summary: null });
		}
	}, [activity, isOut, id, scene]);
	return null;
});

function say({ awake, live, statuses }: Stores, id: SessionId, activity: Activity): void {
	const summary = activity.summary as SessionSummary | null;
	const runs = activity.attention === "working" || summary?.run === "busy";
	// Whoever read along is with it still.
	if (statuses.of(id).runs && !runs && live.of(id) === "shown") {
		awake.ask(id);
	}
	statuses.set(id, {
		run: runOf(activity.attention, summary),
		runs,
		reason: summary?.reason ?? "",
		answeredAt: summary?.answeredAt ?? 0,
		touchedAt: activity.touchedAt,
		main: summary?.main,
	});
}

/** What an agent does, by what Pi says of its session: `attention`, and the summary of its last run. */
function runOf(attention: string, summary: SessionSummary | null): Exclude<Standing, "answered"> {
	if (attention === "needs-you") {
		return "needs-you";
	}
	if (attention === "working" || summary?.run === "busy") {
		return "working";
	}
	if (summary === null) {
		return "new";
	}
	return summary.run === "failed" || summary.run === "stopped" ? summary.run : "idle";
}
