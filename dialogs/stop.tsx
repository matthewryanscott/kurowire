// Agents that are stopped in the middle of a run.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { useKurowire } from "../kurowire.ts";
import { RunEnds, useEndRuns } from "../runs/ends.tsx";
import { isAtWork } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { Ask } from "./ask.tsx";
import { namesOf, StopEnds } from "./ends.tsx";
import { useCalls } from "./frame.tsx";

export function StopDialog({ ids, onClose }: { readonly ids: readonly SessionId[]; readonly onClose: () => void }) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const { pending, error, run } = useCalls(onClose);
	const working = data.agents.filter(({ id }) => ids.includes(id) && isAtWork(statuses, id));
	// Who it was asked of, though some are through by now, or gone.
	const [asked] = useState(() => data.agents.filter(({ id }) => ids.includes(id)));
	const those = working.length === 0 ? asked : working;
	const whom = those.length === 1 ? namesOf(those) : `${those.length} agents`;
	const [also, setAlso] = useState(false);
	const endRuns = useEndRuns(ids);
	const isGone = asked.every(({ id }) => data.agents.every((agent) => agent.id !== id));
	const over = isGone
		? `${namesOf(asked)} ${asked.length === 1 ? "is" : "are"} no longer on the grid.`
		: `${namesOf(asked)} finished meanwhile. There is nothing to stop.`;
	return (
		<Ask
			error={error}
			name="stop"
			onClose={onClose}
			onYes={() =>
				void run(
					async (edit, ctx) => {
						await edit.stop({ ids: working.map(({ id }) => id) }, ctx);
						await (also ? endRuns(edit, ctx) : undefined);
					},
					{ say: `${whom} stopped` },
				)
			}
			over={working.length === 0 ? over : undefined}
			pending={pending}
			title={`Stop ${whom}?`}
			icon={<Does.Stop />}
			yes={`Stop ${whom}`}
		>
			{working.length === 0 ? null : <StopEnds agents={working} />}
			<RunEnds also={also} ids={ids} onAlso={setAlso} />
		</Ask>
	);
}
