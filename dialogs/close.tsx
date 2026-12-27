// A sector that is closed: what goes with it, and what is kept.

import { useState } from "react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { RunEnds, useEndRuns } from "../runs/ends.tsx";
import { CORE, type Sector } from "../shapes.ts";
import { counted } from "../words.ts";
import { Over } from "./ask.tsx";
import styles from "./dialogs.module.css";
import { LeaveEnds, namesOf, wordsFor } from "./ends.tsx";
import { Actions, Frame, Submit, useCalls } from "./frame.tsx";
import { useFreshGit } from "./merge.tsx";

export function CloseDialog({ sector: id, onClose }: { readonly sector: string; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const isFresh = useFreshGit();
	const now = data.sectors.find((each) => each.id === id);
	const [asked] = useState(now);
	const sector = now ?? asked;
	return sector === undefined ? null : (
		<Close isFresh={isFresh} isThere={now !== undefined} onClose={onClose} sector={sector} />
	);
}

function Close({
	sector: { id, name, kind },
	isThere,
	isFresh,
	onClose,
}: {
	readonly sector: Sector;
	/** Whether it is open still. */
	readonly isThere: boolean;
	/** Whether git was read since this was asked. */
	readonly isFresh: boolean;
	readonly onClose: () => void;
}) {
	const { acts, data, git } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const { ahead = 0, dirty = 0 } = git.get(id) ?? {};
	const agents = data.agents.filter((agent) => agent.sector === id);
	const own = kind === "worktree";
	const ids = agents.map((agent) => agent.id);
	// Its folder goes: what runs there would go on without.
	const [also, setAlso] = useState(own);
	const endRuns = useEndRuns(ids);
	const looking = own && !isFresh;
	const unmerged = own && ahead + dirty > 0;
	const work = [
		...(ahead > 0 ? [counted(ahead, "commit")] : []),
		...(dirty > 0 ? [counted(dirty, "uncommitted file")] : []),
	];
	const close = () =>
		run(async (edit, ctx) => {
			await (also ? endRuns(edit, ctx) : undefined);
			const { recovery } = await edit.closeSector({ id, discard: unmerged }, ctx);
			acts.show(CORE);
			if (recovery === "") {
				acts.say(`${name} closed`);
			} else {
				acts.keep(`${name} closed. Its work is kept at ${recovery}`);
			}
		});
	if (!(isThere || pending)) {
		return <Over name="close" onClose={onClose} title={`Close ${name}?`} words="Somebody closed it meanwhile." />;
	}
	return (
		<Frame name="close" onClose={onClose} title={`Close ${name}?`}>
			<div className={styles.form}>
				<ul className={styles.list}>
					<li>{own ? "Its folder and its branch are deleted." : "The project's files stay as they are."}</li>
					<LeaveEnds agents={agents} archive={true} />
					{agents.length === 0 ? null : (
						<li>
							{namesOf(agents)}: {wordsFor(agents).archived}
						</li>
					)}
					{data.pins.some((pin) => pin.sector === id) ? (
						<li>Its notes go off the grid, and stay in the project.</li>
					) : null}
				</ul>
				<RunEnds also={also} ids={ids} lost={own ? "without that folder" : ""} onAlso={setAlso} />
				{looking ? <p className={shared.muted}>Looking for work that isn't merged…</p> : null}
				{unmerged && !looking ? (
					<p className={styles.warning}>
						It has work that isn't merged ({work.join(", ")}). Kurowire keeps a copy in git under{" "}
						<code>refs/kurowire/closed</code>.
					</p>
				) : null}
				<p>There is no undo.</p>
				<Actions error={error} holds={true} onClose={onClose}>
					<Submit
						icon={<Does.TakeOff />}
						disabled={looking}
						onClick={() => void close()}
						pending={pending}
						semantic="negative"
					>
						{unmerged ? "Close without merging" : "Close sector"}
					</Submit>
				</Actions>
			</div>
		</Frame>
	);
}
