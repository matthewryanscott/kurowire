// Agents that change their folder in the middle of a run, as they are moved to another sector.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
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
	// Those that aren't there yet, by somebody else's hand.
	const left = data.agents.filter(({ id, sector }) => ids.includes(id) && sector !== to);
	const [asked] = useState(left);
	const agents = left.length === 0 ? asked : left;
	const working = movedAtWork({ data, statuses }, ids, to);
	const sectorOf = (id: string | undefined) => data.sectors.find((sector) => sector.id === id);
	const [from, into] = [folderOf(sectorOf(agents[0]?.sector)), folderOf(sectorOf(to))];
	const whom = agents.length === 1 ? namesOf(agents) : `${agents.length} agents`;
	const one = working.length === 1;
	const [target] = useState(sectorOf(to)?.name ?? "that sector");
	const isThere = agents.some(({ id }) => data.agents.some((agent) => agent.id === id));
	const over = overWords({ isOpen: sectorOf(to)?.state === "ready", isLeft: left.length > 0, isThere }, whom, target);
	return (
		<Ask
			ends={false}
			name="move"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			over={over}
			title={`Move ${whom} to ${target}?`}
			icon={<Does.Move />}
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

/** Why nobody is to be moved any more. */
function overWords(
	{ isOpen, isLeft, isThere }: { readonly isOpen: boolean; readonly isLeft: boolean; readonly isThere: boolean },
	whom: string,
	target: string,
): string | undefined {
	if (!isOpen) {
		return `${target} was closed meanwhile.`;
	}
	if (isLeft) {
		return undefined;
	}
	return isThere ? `Somebody moved ${whom} there meanwhile.` : `Somebody took ${whom} off the grid meanwhile.`;
}
