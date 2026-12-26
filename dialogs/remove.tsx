// Cards that leave the grid with something under way that an undo doesn't bring back.

import { useKurowire } from "../kurowire.ts";
import { agentsIn, stakeOf } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { listed } from "../words.ts";
import { Ask } from "./ask.tsx";
import { LeaveEnds, wordsFor } from "./ends.tsx";

export function RemoveDialog({
	ids,
	name,
	archive,
	yes,
	onClose,
}: {
	readonly ids: readonly string[];
	/** What all of it is called. */
	readonly name: string;
	/** Whether the agents' sessions are put away; else they are kept, and go on. */
	readonly archive: boolean;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const agents = agentsIn(data, ids);
	const { working, had, gave, daemons } = stakeOf({ data, statuses }, agents);
	const lost = [
		...(archive && working.length > 0 ? ["the work under way"] : []),
		...(had.length + gave.length > 0 ? ["the tasks"] : []),
		...(daemons.length > 0 ? [daemons.length === 1 ? "the daemon" : "the daemons"] : []),
	];
	return (
		<Ask
			ends={archive || lost.length > 0}
			name="remove"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			title={archive ? `Remove ${name}?` : `Take ${name} off the grid?`}
			yes={archive ? `Remove ${name}` : `Take ${name} off`}
		>
			<ul>
				<LeaveEnds agents={agents} archive={archive} />
				{archive ? <li>{wordsFor(agents).away}</li> : null}
			</ul>
			<p>
				Undo puts {name} back on the grid{lost.length === 0 ? "" : `, but not ${listed(lost)}`}.
			</p>
		</Ask>
	);
}
