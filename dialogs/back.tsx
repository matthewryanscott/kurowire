// Agents that come back on the grid by an undo in the middle of a run, and with that to their sector's folder.

import { Does } from "../action-icons.tsx";
import { useKurowire } from "../kurowire.ts";
import type { Agent } from "../shapes.ts";
import { Ask } from "./ask.tsx";
import { namesOf } from "./ends.tsx";
import { folderOf } from "./move.tsx";

export function BackDialog({
	agents,
	name,
	yes,
	onClose,
}: {
	/** Those at work. */
	readonly agents: readonly Agent[];
	/** What all that comes back is called. */
	readonly name: string;
	readonly yes: () => void;
	readonly onClose: () => void;
}) {
	const { data } = useKurowire();
	return (
		<Ask
			ends={false}
			name="back"
			onClose={onClose}
			onYes={() => {
				onClose();
				yes();
			}}
			over={
				agents.every(({ id }) => data.agents.some((agent) => agent.id === id))
					? `Somebody put ${name} back meanwhile.`
					: undefined
			}
			title={`Put ${name} back on the grid?`}
			icon={<Does.Restore />}
			yes={`Put ${name} back`}
		>
			<ul>
				{agents.map((agent) => (
					<li key={agent.id}>
						{namesOf([agent])} is at work, and goes on in{" "}
						{folderOf(data.sectors.find(({ id }) => id === agent.sector))} from the next step on.
					</li>
				))}
				<li>What was changed so far stays where it is, and doesn't come along.</li>
			</ul>
		</Ask>
	);
}
