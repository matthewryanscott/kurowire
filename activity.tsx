// The activity: what is under way between the agents, and what went by, newest first. A press goes to the agent.

import { IconButton, SegmentedControl } from "@earendil-works/elanor-react";
import { CloseIcon, useThing } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { useState } from "react";
import { Does } from "./action-icons.tsx";
import styles from "./activity.module.css";
import { Since } from "./clock.tsx";
import { GridKind } from "./contract.ts";
import { Hint } from "./controls/hint.tsx";
import { Choice, Frame } from "./dialogs/frame.tsx";
import shared from "./kurowire.module.css";
import { useKurowire } from "./kurowire.ts";
import { WORD } from "./links/link-card.tsx";
import { Sign } from "./parts/sign.tsx";
import { usePast, useTaskWords } from "./past.ts";
import { whoOf } from "./roles/reading.tsx";
import type { DeletedNote } from "./seen.ts";
import type { TaskLine, Traffic } from "./shapes.ts";
import { SCREEN, useStands } from "./sheets/long.tsx";
import { plainWords, wordFor } from "./words.ts";

/** What went by has the same dots as the tasks. */
const TONE = { task: "working", message: "idle", result: "done", failed: "failed" } as const;
const TASK_TONE = { open: "working", done: "done", failed: "failed", cancelled: "failed" } as const;
const STATE = { open: "Under way", done: "Answered", failed: "No answer", cancelled: "Taken back" } as const;

type Part = "tasks" | "all";
const PARTS = [
	["tasks", "Tasks"],
	["all", "Everything"],
] as const satisfies readonly (readonly [Part, string])[];

export function Activity({ onClose }: { readonly onClose: () => void }) {
	const [shows, setShows] = useState<Part>("tasks");
	return (
		<aside aria-label="Activity" className={styles.activity} data-kurowire-activity-panel="" data-kurowire-solid="">
			<header className={styles.activityHead}>
				<SegmentedControl.Root
					aria-label="What to show"
					density="compact"
					onValueChange={(value) => value[0] !== undefined && setShows(value[0] as Part)}
					value={[shows]}
				>
					{PARTS.map(([part, words]) => (
						<SegmentedControl.Item key={part} value={part}>
							{words}
						</SegmentedControl.Item>
					))}
				</SegmentedControl.Root>
				<Hint label="Close" soon={true}>
					<IconButton aria-label="Close the activity" onClick={onClose}>
						<CloseIcon />
					</IconButton>
				</Hint>
			</header>
			<div className={styles.activityBody}>{shows === "all" ? <Everything /> : <Tasks />}</div>
		</aside>
	);
}

/** The same on a phone, where there is no other side of the grid. */
export function ActivitySheet({ onClose }: { readonly onClose: () => void }) {
	const [shows, setShows] = useState<Part>("tasks");
	const most = useStands() ? ALL : SCREEN;
	return (
		<Frame
			name="activity"
			onClose={onClose}
			parts={<Choice handle="activity-part" label="What to show" of={PARTS} onPick={setShows} value={shows} />}
			title="Activity"
		>
			<div className={styles.inSheet}>{shows === "all" ? <Everything most={most} /> : <Tasks most={most} />}</div>
		</Frame>
	);
}

/** Those it shows at most, where that isn't all of them. */
interface Most {
	readonly most?: number;
}
const ALL = Number.POSITIVE_INFINITY;

function Tasks({ most = ALL }: Most) {
	const { data } = useKurowire();
	const open = data.tasks.filter((task) => task.state === "open");
	const over = data.tasks.filter((task) => task.state !== "open");
	if (data.tasks.length === 0) {
		return (
			<p className={shared.muted}>
				When an agent assigns a task to another, it shows here until the answer is back, and after.
			</p>
		);
	}
	const row = (task: TaskLine) => <Row key={task.id} task={task} />;
	// One list: a task that one reads stays unfolded as its answer comes and it goes down to the earlier ones.
	return [
		open.length === 0 ? null : <h3 key="open">Under way</h3>,
		...open.slice(0, most).map(row),
		over.length === 0 ? null : <h3 key="over">Earlier</h3>,
		...over.slice(0, Math.max(0, most - open.length)).map(row),
	];
}

function Row({ task }: { readonly task: TaskLine }) {
	const { acts, mayEdit, data } = useKurowire();
	const [unfolded, setUnfolded] = useState(false);
	const open = task.state === "open";
	return (
		<article className={styles.task} data-kurowire-task={task.title} data-state={task.state}>
			<button
				aria-expanded={unfolded}
				className={styles.taskTitle}
				onClick={() => setUnfolded(!unfolded)}
				type="button"
			>
				<span className={shared.dot} data-tone={TASK_TONE[task.state]} />
				<span>{plainWords(task.title)}</span>
			</button>
			<p className={styles.taskLine}>
				<span>
					<Who id={task.from} /> to <Who id={task.to} />
				</span>
				<span>{open ? <Since since={task.at} /> : <TimeAgo at={task.endedAt ?? task.at} />}</span>
				{open && mayEdit && data.agents.some((agent) => agent.id === task.from) ? (
					<Sign
						ends={true}
						Icon={Does.Undo}
						label="Take back…"
						of={plainWords(task.title)}
						onClick={() => acts.open({ kind: "takeBack", task })}
					/>
				) : null}
			</p>
			{unfolded ? <Words task={task} /> : null}
		</article>
	);
}

/** What a task is and what came of it, as its agents wrote it. */
function Words({ task }: { readonly task: TaskLine }) {
	const words = useTaskWords(task);
	if (words === undefined) {
		return null;
	}
	if (words === null) {
		return <p className={shared.muted}>What it says can't be read just now.</p>;
	}
	return (
		<div className={styles.taskBody}>
			<p>{words.details}</p>
			{task.state === "open" ? null : (
				<>
					<b>{STATE[task.state]}</b>
					<p>{words.result}</p>
				</>
			)}
		</div>
	);
}

const DELETED = ["deletedNotes"] as const;

function Everything({ most = ALL }: Most) {
	const { grid, workspace } = useKurowire();
	// Read here alone: the grid itself has no use for it.
	const hold = useThing(GridKind, workspace, grid as never, DELETED);
	const deleted: readonly DeletedNote[] = hold.kind === "ready" ? hold.held.data.deletedNotes : [];
	const past = usePast();
	if (past === undefined) {
		return null;
	}
	const all = [
		...past.map((one) => ({ at: one.at, id: one.id, line: <Went one={one} /> })),
		...deleted.map((one) => ({ at: one.at, id: one.id, line: <Deleted note={one} /> })),
	].toSorted((a, b) => b.at - a.at);
	if (all.length === 0) {
		return <p className={shared.muted}>Nothing went between the agents yet.</p>;
	}
	return (
		<ol className={styles.feed}>
			{all.slice(0, most).map(({ id, line }) => (
				<li key={id}>{line}</li>
			))}
		</ol>
	);
}

/** What one agent sent another. */
const Went = ({ one }: { readonly one: Traffic }) => (
	<>
		<span className={shared.dot} data-tone={TONE[one.kind]} />
		<p>
			<Who id={one.from} /> {WORD[one.kind]}{" "}
			{one.kind === "task" || one.kind === "message" ? <span className={shared.muted}>to </span> : null}
			<Who id={one.to} />
			<TimeAgo at={one.at} />
		</p>
		<p className={styles.feedText}>{plainWords(one.text)}</p>
	</>
);

/** A note that is gone for good, and who did that. */
const Deleted = ({ note }: { readonly note: DeletedNote }) => (
	<>
		<span className={shared.dot} data-tone="failed" />
		<p data-kurowire-deleted-note={note.name}>
			{whoOf(note)} <span className={shared.muted}>deleted</span>
			<TimeAgo at={note.at} />
		</p>
		<p className={styles.feedText}>
			The {wordFor([note])} “{note.name}”
		</p>
	</>
);

/** An agent's name, a way to its card. */
function Who({ id }: { readonly id: string }) {
	const { data, acts } = useKurowire();
	const agent = data.agents.find((each) => each.id === id);
	if (agent === undefined) {
		return <span className={shared.muted}>a removed agent</span>;
	}
	return (
		<button className={styles.whoLink} onClick={() => acts.show(agent.sector, agent.id)} type="button">
			{agent.name}
		</button>
	);
}
