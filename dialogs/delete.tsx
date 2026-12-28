// What is deleted for good: a daemon, the grid itself, and a protocol of the library's, which every grid offers.

import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { useDeleteGrid } from "../deleting.ts";
import { useKurowire } from "../kurowire.ts";
import type { Daemon } from "../shapes.ts";
import { isAtWork } from "../stake.ts";
import { useStatuses } from "../stores/statuses.ts";
import { counted, listed, worded } from "../words.ts";
import { Ask } from "./ask.tsx";
import { Folders, namesOf, useFoldersAfter, wordsFor } from "./ends.tsx";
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
			icon={<Does.Delete />}
			yes="Delete daemon"
		>
			<p>{agent} isn't sent this any more:</p>
			<blockquote>{prompt}</blockquote>
			<p>What {agent} works on now goes on. There is no undo. To hold the daemon instead, switch it off.</p>
		</Ask>
	);
}

/** The whole grid. Pi's sidebar deletes one too, and asks in words that go for anything. */
export function DeleteGrid({ onClose }: { readonly onClose: () => void }) {
	const { data, statuses } = useKurowire();
	useStatuses(statuses);
	const remove = useDeleteGrid();
	const { pending, error, run } = useAction();
	const { agents, daemons } = data;
	const after = useFoldersAfter(agents);
	const open = data.tasks.filter(({ state }) => state === "open").length;
	const sectors = data.sectors.filter(({ kind }) => kind === "worktree").map(({ name }) => name);
	const working = agents.filter(({ id }) => isAtWork(statuses, id));
	return (
		<Ask
			error={error === undefined ? undefined : worded(error)}
			looking={after === undefined}
			name="delete"
			onClose={onClose}
			onYes={() => void run(async (context) => remove?.(context))}
			pending={pending}
			title="Delete this grid?"
			icon={<Does.Delete />}
			yes="Delete grid"
		>
			<ul>
				{agents.length === 0 ? null : (
					<li>
						{namesOf(agents)} {agents.length === 1 ? "keeps its session" : "keep their sessions"}, with all that
						was said, and can write to other sessions again.
					</li>
				)}
				{working.length === 0 ? null : (
					<li>
						{namesOf(working)} {wordsFor(working).runGoesOn}
					</li>
				)}
				<Folders after={after} agents={agents} />
				{open === 0 ? null : (
					<li>
						{counted(open, "open task")} on it {open === 1 ? "ends" : "end"} with it. Whoever waits for an answer
						isn't told.
					</li>
				)}
				{daemons.length === 0 ? null : (
					<li>
						{counted(daemons.length, "daemon")} on it {daemons.length === 1 ? "ends" : "end"} with it.
					</li>
				)}
				{sectors.length === 0 ? null : (
					<li>
						The {sectors.length === 1 ? "folder and branch" : "folders and branches"} of {listed(sectors)} stay on
						disk. Close a sector first to be rid of them.
					</li>
				)}
				<li>Notes stay in the project.</li>
			</ul>
			<p>There is no undo.</p>
		</Ask>
	);
}

/** A protocol, one's own or a default. */
export function DeleteSaved({
	name,
	isThere,
	isDefault,
	...ask
}: {
	readonly name: string;
	/** Whether it is there still. */
	readonly isThere: boolean;
	/** Whether it comes with Kurowire. */
	readonly isDefault: boolean;
	readonly pending?: boolean;
	readonly error?: string | undefined;
	readonly onYes: () => void;
	readonly onClose: () => void;
}) {
	return (
		<Ask
			name="delete"
			over={isThere ? undefined : "It was deleted meanwhile."}
			title={`Delete the protocol “${name}”?`}
			icon={<Does.Delete />}
			yes="Delete protocol"
			{...ask}
		>
			<ul>
				<li>No grid offers it any more, in any project.</li>
				<li>Agents, cells and notes that came from it stay where they are.</li>
			</ul>
			<p>{isDefault ? "“Bring the defaults back” is where they are." : "There is no undo."}</p>
		</Ask>
	);
}
