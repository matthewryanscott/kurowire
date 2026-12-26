// Agents that change their folder in the middle of a run, as they are moved to another sector.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useKurowire } from "../kurowire.ts";
import type { Sector } from "../shapes.ts";
import { movedAtWork } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { Ask } from "./ask.tsx";
import { namesOf } from "./ends.tsx";

/** Where the agents of a sector work. */
export const folderOf = (sector: Sector | undefined): string =>
	sector?.kind === "worktree" ? `the folder of the branch ${sector.branch}` : "the project's folder";

export function MoveDialog({
	ids,
	to,
	yes,
	onClose,
}: {
	readonly ids: readonly SessionId[];
	readonly to: string;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const agents = data.agents.filter(({ id }) => ids.includes(id));
	const working = movedAtWork({ data, statuses }, ids, to);
	const sectorOf = (id: string | undefined) => data.sectors.find((sector) => sector.id === id);
	const [from, into] = [folderOf(sectorOf(agents[0]?.sector)), folderOf(sectorOf(to))];
	const whom = agents.length === 1 ? namesOf(agents) : `${agents.length} agents`;
	const one = working.length === 1;
	return (
		<Ask
			ends={false}
			name="move"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			title={`Move ${whom} to ${sectorOf(to)?.name ?? "that sector"}?`}
			yes={`Move ${whom}`}
		>
			<ul>
				{working.length === 0 ? null : (
					<li>
						{namesOf(working)} {one ? "is" : "are"} at work, and {one ? "goes" : "go"} on in {into} from the next
						step on.
					</li>
				)}
				<li>What was changed so far stays in {from}, and doesn't come along.</li>
			</ul>
			<p>Undo moves {agents.length === 1 ? "it" : "them"} back, but not what is changed there by then.</p>
		</Ask>
	);
}
