// What goes on in the background, on a phone: a list like all others. A press opens one: what it writes, and the way to end
// it. What the runs are and do is said in `runs/`.

import { Button } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { TerminalIcon } from "@earendil-works/pi-roam/v1/web";
import { useState, useSyncExternalStore } from "react";
import dialogs from "../dialogs/dialogs.module.css";
import { Frame, Refusal, Toggle, Ways } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { nameIn } from "../runs/book.ts";
import { About, useOutput, useRunWays } from "../runs/dialog.tsx";
import { RunSign, RunTime } from "../runs/line.tsx";
import type { Run } from "../runs/shape.ts";
import { SheetStep } from "./frame.tsx";
import { Heading, Row, Rows } from "./row.tsx";

export function RunsSheet({
	of,
	onClose,
}: {
	/** Whose; left out: everybody's. */
	readonly of: readonly SessionId[] | undefined;
	readonly onClose: () => void;
}) {
	const { data, book } = useKurowire();
	useSyncExternalStore(book.subscribe, () => book.version);
	const [picked, setPicked] = useState<string>();
	const all = data.runs.filter(({ session }) => of?.includes(session) ?? true);
	const open = all.find(({ id }) => id === picked);
	return (
		<Frame name="runs" onClose={onClose} title="In the background">
			{open === undefined ? (
				<All onPick={setPicked} runs={all} />
			) : (
				<One key={open.id} onBack={() => setPicked(undefined)} run={open} />
			)}
		</Frame>
	);
}

function All({ runs, onPick }: { readonly runs: readonly Run[]; readonly onPick: (id: string) => void }) {
	const { book } = useKurowire();
	const ownerOf = useOwner();
	const [going, over] = [runs.filter(isGoing), runs.filter((run) => !isGoing(run))];
	const row = (run: Run) => (
		<Row
			end={isGoing(run) ? <RunSign state={run.state} /> : undefined}
			handle={{ "data-kurowire-run-row": nameIn(book, run.id) }}
			icon={<TerminalIcon />}
			key={run.id}
			leads={true}
			line={
				<>
					{ownerOf(run)} · <RunTime run={run} />
				</>
			}
			name={nameIn(book, run.id)}
			onPress={() => onPick(run.id)}
		/>
	);
	return (
		<>
			{going.length === 0 ? <p className={shared.muted}>Nothing runs in the background.</p> : null}
			<Rows>
				{going.map(row)}
				{over.length === 0 ? null : <Heading>Ended in the last day</Heading>}
				{over.map(row)}
			</Rows>
		</>
	);
}
const isGoing = ({ state }: Run): boolean => state === "running";

/** Who began a run, by name. */
function useOwner(): (run: Run) => string {
	const { data } = useKurowire();
	return ({ session }) => data.agents.find(({ id }) => id === session)?.name ?? "An agent no longer here";
}

/** One of them: what it is and what it wrote last, and the way to end it. */
function One({ run, onBack }: { readonly run: Run; readonly onBack: () => void }) {
	const { book, mayEdit } = useKurowire();
	const ownerOf = useOwner();
	const { id } = run;
	const name = nameIn(book, id);
	const words = book.of(id);
	const output = useOutput(book, id, words !== undefined && words.log !== "", isGoing(run));
	return (
		<div className={dialogs.form} data-kurowire-run-open={name}>
			<SheetStep onBack={onBack} title={name} />
			<p className={shared.muted}>
				{ownerOf(run)} · <RunTime run={run} />
			</p>
			<About output={output} words={words} />
			{mayEdit && isGoing(run) ? <Going run={run} /> : null}
		</div>
	);
}

/** Of one that goes on: whether it counts, and Stop, which asks first. */
function Going({ run }: { readonly run: Run }) {
	const { pending, error, stop, count } = useRunWays(run);
	const [asks, setAsks] = useState(false);
	return (
		<>
			<Toggle
				checked={!run.hidden}
				hint={run.hidden ? "The grid doesn't say that it runs" : "The grid says that it runs"}
				label="Count it"
				name="count-run"
				onChange={count}
			/>
			<Refusal error={error} />
			{asks ? <p>It ends in the middle of what it does, with all it started.</p> : null}
			<Ways>
				{asks ? (
					<Button hierarchy="secondary" onClick={() => setAsks(false)}>
						Cancel
					</Button>
				) : null}
				<Button
					data-kurowire-stop-run=""
					hierarchy={asks ? "primary" : "secondary"}
					onClick={asks ? stop : () => setAsks(true)}
					pending={pending}
					semantic="negative"
				>
					{asks ? "Stop it" : "Stop…"}
				</Button>
			</Ways>
		</>
	);
}
