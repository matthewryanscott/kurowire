// How every agent on the grid does, followed for all of its page.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { SessionSummary } from "@earendil-works/pi-roam/v1/sessions";
import { useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect } from "react";
import type { Standing } from "../stores/statuses.ts";
import type { Scene } from "./scene.ts";

const ACTIVITY = ["activity"] as const;

/** Follows one agent's session into the statuses; draws nothing. */
export const Watch = memo(function WatchView({
	id,
	scene: { awake, live, statuses },
}: {
	readonly id: SessionId;
	readonly scene: Pick<Scene, "awake" | "live" | "statuses">;
}) {
	const hold = useWorkspace(id, ACTIVITY);
	const activity = hold.kind === "ready" ? hold.held.data.activity : undefined;
	useEffect(() => {
		if (activity === undefined) {
			// One whose session can't be read is new as far as anybody knows, and nothing waits for it.
			if ((hold.kind === "failed" || hold.kind === "unavailable") && !statuses.knows(id)) {
				statuses.set(id, { run: "new", runs: false, reason: "", answeredAt: 0, touchedAt: 0, main: undefined });
			}
			return;
		}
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
	}, [activity, hold.kind, id, awake, live, statuses]);
	return null;
});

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
