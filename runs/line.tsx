// What runs without its agent, on that agent's card: what it is, since when and what it wrote last. The agent is at rest,
// its work isn't, so it has a sign of its own beside how the agent does: a square, where an agent has a ring.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { memo, useSyncExternalStore } from "react";
import { Since } from "../clock.tsx";
import { useStill } from "../kurowire.ts";
import { percent } from "../words.ts";
import { nameIn, useRunsOf, useWords } from "./book.ts";
import styles from "./runs.module.css";
import type { Run, RunState } from "./shape.ts";

/** The sign of a run, in the colour of how it does. */
export const RunSign = ({ state }: { readonly state: RunState }) => (
	<span aria-hidden="true" className={styles.sign} data-state={state} />
);

/** How a run does, beside its name: since when it goes, how far it is, or how it ended. */
export const RunTime = ({ run: { at, state, endedAt, progress } }: { readonly run: Run }) =>
	state === "running" ? (
		<span className={styles.time}>
			{progress === null ? null : `${percent(progress)}% · `}
			<Since since={at} />
		</span>
	) : (
		<span className={styles.time}>
			{state} {endedAt === null ? null : <TimeAgo at={endedAt} />}
		</span>
	);

/** On a card: the first of them, and how many more. A press shows them all. */
export const RunLine = memo(function RunLineView({ id }: { readonly id: SessionId }) {
	const { acts, book } = useStill();
	const [first, ...more] = useRunsOf(id);
	const words = useWords(book, first?.id ?? "");
	if (first === undefined) {
		return null;
	}
	const name = nameIn(book, first.id);
	return (
		<button
			className={styles.line}
			data-kurowire-run={name}
			data-state={first.state}
			onClick={() => acts.open({ kind: "runs", of: [id] })}
			onDoubleClick={(event) => event.stopPropagation()}
			onPointerDown={(event) => event.stopPropagation()}
			title={`${name}: what runs in the background`}
			type="button"
		>
			<RunSign state={first.state} />
			<strong className={styles.name}>{name}</strong>
			<RunTime run={first} />
			{more.length === 0 ? null : <span className={styles.more}>+{more.length}</span>}
			<span className={styles.last}>{words?.line}</span>
		</button>
	);
});

/** In a cell's row: the sign, and since when. */
export const RunMark = memo(function RunMarkView({ id }: { readonly id: SessionId }) {
	const { book } = useStill();
	const [first, ...more] = useRunsOf(id);
	const name = useSyncExternalStore(book.subscribe, () => (first === undefined ? "" : nameIn(book, first.id)));
	return first === undefined ? null : (
		<span
			className={styles.mark}
			data-kurowire-run={name}
			data-state={first.state}
			title={`${name}${more.length === 0 ? "" : ` and ${more.length} more`} in the background`}
		>
			<RunSign state={first.state} />
			<RunTime run={first} />
		</span>
	);
});
