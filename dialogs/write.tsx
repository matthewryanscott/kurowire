// The person's own words to several agents at once, each in its own conversation; to a cell: to all of it, or as one.

import { TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { giveAsOne } from "../cells/give.ts";
import styles from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { Actions, Choice, Form, Frame, Submit, sendOnEnter, useCaretFirst } from "./frame.tsx";

export function WriteDialog({
	ids,
	cell: of,
	onClose,
	write,
}: {
	readonly ids: readonly SessionId[];
	readonly cell: string | undefined;
	readonly onClose: () => void;
	readonly write: (ids: readonly SessionId[], text: string) => Promise<void>;
}) {
	const hasCaret = useCaretFirst();
	const { data, acts, statuses } = useKurowire();
	const [written, setWritten] = useState("");
	const [way, setWay] = useState<"one" | "all">("one");
	const agents = data.agents.filter((agent) => ids.includes(agent.id));
	const cell = data.cells.find(({ id }) => id === of);
	const text = written.trim();
	// A session that sleeps takes a while to take it: nobody waits here for that, and one not sent is told of (`write`).
	const send = () => {
		if (agents.length === 0) {
			return;
		}
		if (cell !== undefined && way === "one") {
			void giveAsOne({ acts, statuses }, cell.name, agents, text);
		} else {
			void write(ids, text);
			acts.say(`Sent to ${agents.length} agents`);
		}
		onClose();
	};
	return (
		<Frame
			low={true}
			name="write"
			onClose={onClose}
			title={cell === undefined ? `Write to ${agents.length} agents` : `Something for ${cell.name}`}
		>
			<Form onSend={send} ready={text !== ""}>
				{cell === undefined || agents.length < 2 ? null : (
					<Choice
						label="Who takes it"
						of={[
							["one", "A task for the cell"],
							["all", "Tell everyone"],
						]}
						onPick={setWay}
						value={way}
					/>
				)}
				<p className={styles.muted}>
					{cell !== undefined && way === "one" && agents.length > 1
						? "They work it out between them, and one of them answers for all."
						: `${agents.map((agent) => agent.name).join(", ")}. Each gets it as your own message.`}
				</p>
				<TextArea
					aria-label="Message"
					autoFocus={hasCaret}
					data-kurowire-field="write"
					onKeyDown={sendOnEnter}
					onValueChange={setWritten}
					rows={5}
					value={written}
				/>
				<Actions onClose={onClose}>
					<Submit icon={<Does.Send />} disabled={text === ""}>
						Send
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}
