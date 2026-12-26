// What is deleted for good: a daemon, and a protocol or a role of the library's, which every grid offers.

import { type ReactNode, useState } from "react";
import { useKurowire } from "../kurowire.ts";
import type { Daemon } from "../shapes.ts";
import { Ask } from "./ask.tsx";
import { useCalls } from "./frame.tsx";

export function DeleteDaemon({
	daemon: { id, name, prompt, to },
	onClose,
}: {
	readonly daemon: Daemon;
	readonly onClose: () => void;
}) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const [agent] = useState(data.agents.find((each) => each.id === to)?.name ?? "Its agent");
	return (
		<Ask
			error={error}
			name="delete"
			onClose={onClose}
			onYes={() => void run((edit, ctx) => edit.removeDaemon({ id }, ctx))}
			pending={pending}
			over={data.daemons.some((daemon) => daemon.id === id) ? undefined : "It was deleted meanwhile."}
			title={`Delete the daemon “${name}”?`}
			yes="Delete daemon"
		>
			<p>{agent} isn't sent this any more:</p>
			<blockquote>{prompt}</blockquote>
			<p>What {agent} works on now goes on. There is no undo. To hold the daemon instead, switch it off.</p>
		</Ask>
	);
}

/** `what`: a protocol or a role somebody saved. */
export function DeleteSaved({
	what,
	name,
	isThere,
	...ask
}: {
	readonly what: "protocol" | "role";
	readonly name: string;
	/** Whether it is there still. */
	readonly isThere: boolean;
	readonly pending?: boolean;
	readonly error?: string | undefined;
	readonly onYes: () => void;
	readonly onClose: () => void;
}) {
	const stays: Record<typeof what, ReactNode> = {
		protocol: "Agents, cells and notes that came from it stay where they are.",
		role: "Agents that have it keep it, with their brief.",
	};
	return (
		<Ask
			name="delete"
			over={isThere ? undefined : "It was deleted meanwhile."}
			title={`Delete the ${what} “${name}”?`}
			yes={`Delete ${what}`}
			{...ask}
		>
			<ul>
				<li>No grid offers it any more, in any project.</li>
				<li>{stays[what]}</li>
			</ul>
			<p>There is no undo.</p>
		</Ask>
	);
}
