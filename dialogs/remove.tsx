// Cards that leave the grid with something under way that an undo doesn't bring back.

import { useState } from "react";
import { removal } from "../grid/leaving-steps.ts";
import { useKurowire } from "../kurowire.ts";
import type { Agent } from "../shapes.ts";
import { agentsIn, stakeOf } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { listed } from "../words.ts";
import { Ask } from "./ask.tsx";
import { LeaveEnds, useFoldersAfter, wordsFor } from "./ends.tsx";

const NONE: readonly Agent[] = [];

export function RemoveDialog({
	ids,
	archive,
	yes,
	onClose,
}: {
	readonly ids: readonly string[];
	/** Whether the agents' sessions are put away; else they are kept, and go on. */
	readonly archive: boolean;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const agents = agentsIn(data, ids);
	const after = useFoldersAfter(archive ? NONE : agents);
	const { gone, name: now } = removal(data, ids);
	const [asked] = useState(now);
	const name = gone.length === 0 ? asked : now;
	const { working, had, gave, daemons } = stakeOf({ data, statuses }, agents);
	const lost = [
		...(archive && working.length > 0 ? ["the work under way"] : []),
		...(had.length + gave.length > 0 ? ["the tasks"] : []),
		...(daemons.length > 0 ? [daemons.length === 1 ? "the daemon" : "the daemons"] : []),
	];
	return (
		<Ask
			ends={archive || lost.length > 0}
			looking={after === undefined}
			name="remove"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			over={gone.length === 0 ? `Somebody took ${name} off the grid meanwhile.` : undefined}
			title={archive ? `Remove ${name}?` : `Take ${name} off the grid?`}
			yes={archive ? `Remove ${name}` : `Take ${name} off`}
		>
			<ul>
				<LeaveEnds after={after} agents={agents} archive={archive} />
				{archive ? <li>{wordsFor(agents).away}</li> : null}
			</ul>
			<p>
				Undo puts {name} back on the grid{lost.length === 0 ? "" : `, but not ${listed(lost)}`}.
			</p>
		</Ask>
	);
}
