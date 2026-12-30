// How an agent does, in one word and its colour.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CheckIcon, ForumIcon, MoreHorizIcon, WarningIcon } from "@earendil-works/pi-roam/v1/web";
import { type ComponentType, memo } from "react";
import { CircleIcon, ClockIcon, StopIcon } from "../icons.tsx";
import { type Doing, useStill } from "../kurowire.ts";
import { useNow } from "../stores/now.ts";
import { useStatus } from "../stores/statuses.ts";
import styles from "./glance.module.css";
import { isPartly } from "./plans.ts";

export interface Pill {
	readonly word: string;
	readonly look: string;
	readonly Icon: ComponentType | undefined;
}

const DONE: Pill = { word: "Done", look: "done", Icon: CheckIcon };
/** It said something, and its own plan says that there is more to do. */
const ANSWERED: Pill = { word: "Answered", look: "answered", Icon: ForumIcon };

/** How an agent does, in one word; `partly`: it is through with a part of its plan only (`isPartly`). */
export const pillOf = (tone: Doing["tone"], answered: boolean, partly = false): Pill => {
	const said = partly ? ANSWERED : DONE;
	switch (tone) {
		case "working":
			return { word: "Running", look: "running", Icon: undefined };
		case "waiting":
			return { word: "Waiting", look: "waiting", Icon: MoreHorizIcon };
		case "needs":
			return { word: "Needs you", look: "needs", Icon: ClockIcon };
		case "failed":
			return { word: "Failed", look: "failed", Icon: WarningIcon };
		case "stopped":
			return { word: "Stopped", look: "stopped", Icon: StopIcon };
		case "answered":
			return said;
		case "idle":
			return answered ? said : { word: "Ready", look: "ready", Icon: CircleIcon };
	}
};

const PLAIN = new Set(["Running", "Done", "Answered", "Ready", "New answer", "Needs you", "Stopped"]);

/** What an agent does beyond what its pill says: whom it waits on, why it failed. */
export const detailOf = ({ words }: Doing): string => (PLAIN.has(words) ? "" : words);

/** One word in its colour; `brief`: its sign alone, where a row has no room. */
export const PillView = ({
	pill: { word, look, Icon },
	fresh,
	title,
	brief = false,
}: {
	readonly pill: Pill;
	/** Something nobody has seen yet. */
	readonly fresh: boolean;
	readonly title: string;
	readonly brief?: boolean;
}) => (
	<span
		className={styles.pill}
		data-brief={brief ? "" : undefined}
		data-kurowire-pill={word}
		data-look={look}
		data-new={fresh ? "" : undefined}
		title={title}
	>
		{Icon === undefined ? <span className={styles.spinner} /> : <Icon />}
		<span className={styles.pillWord}>{word}</span>
	</span>
);

export const StatusPill = memo(function StatusPillView({
	id,
	does,
	now,
	brief = false,
}: {
	readonly id: SessionId;
	readonly does: Doing;
	/** What it does right now, said where the pill is pointed at. */
	readonly now: string;
	readonly brief?: boolean;
}) {
	const { now: store, statuses } = useStill();
	const { answeredAt } = useStatus(statuses, id);
	const partly = useNow(store, ({ data }) => isPartly(data.agents.find((agent) => agent.id === id)?.plan));
	const pill = pillOf(does.tone, answeredAt > 0, partly);
	const fresh = does.tone === "answered";
	return (
		<PillView
			brief={brief}
			fresh={fresh}
			pill={pill}
			title={now || detailOf(does) || (fresh ? "An answer you haven't seen" : pill.word)}
		/>
	);
});
