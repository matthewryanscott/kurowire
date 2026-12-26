// Agents that are stopped in the middle of a run.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useKurowire } from "../kurowire.ts";
import { isAtWork } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { Ask } from "./ask.tsx";
import { namesOf, StopEnds } from "./ends.tsx";
import { useCalls } from "./frame.tsx";

export function StopDialog({ ids, onClose }: { readonly ids: readonly SessionId[]; readonly onClose: () => void }) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const { pending, error, run } = useCalls(onClose);
	const agents = data.agents.filter(({ id }) => ids.includes(id));
	const working = agents.filter(({ id }) => isAtWork(statuses, id));
	const whom = agents.length === 1 ? namesOf(agents) : `${agents.length} agents`;
	return (
		<Ask
			error={error}
			name="stop"
			onClose={onClose}
			onYes={() => void run((edit, ctx) => edit.stop({ ids: [...ids] }, ctx), { say: `${whom} stopped` })}
			pending={pending}
			title={`Stop ${whom}?`}
			yes={`Stop ${whom}`}
		>
			{working.length === 0 ? (
				<p>{namesOf(agents)} finished meanwhile. There is nothing to stop.</p>
			) : (
				<StopEnds agents={working} />
			)}
		</Ask>
	);
}
