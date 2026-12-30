// An agent as a row of a sheet: its face, its name, what it does now or wants of the person, and how it does as a sign.

import { memo, type ReactNode } from "react";
import { FaceOf } from "../glance/face.tsx";
import { useJob } from "../glance/job.tsx";
import { StatusPill } from "../glance/pill.tsx";
import { usePlan } from "../glance/plan.tsx";
import { useDoing } from "../kurowire.ts";
import { useAsking } from "../questions/here.tsx";
import { gist } from "../roles/here.ts";
import type { Agent } from "../shapes.ts";
import styles from "./agent-row.module.css";
import { Row } from "./row.tsx";

/** What it wants of the person, or else what it is at; at rest what it was asked last. */
function useLine(agent: Agent): ReactNode {
	const { tone, words } = useDoing(agent.id);
	const asking = useAsking(agent.id);
	const plan = usePlan(agent);
	const job = useJob(agent);
	switch (tone) {
		case "needs":
			return (
				<>
					<b className={styles.needs}>Needs you</b> {asking?.about}
				</>
			);
		case "failed":
			return (
				<>
					<b className={styles.failed}>Failed</b> {words.replace(FAILED, "")}
				</>
			);
		case "working":
		case "waiting":
			return (tone === "working" ? plan?.steps[plan.done] : undefined) ?? words;
		default:
			return plan?.steps[plan.done] ?? (job || (agent.brief === "" ? words : gist(agent)));
	}
}
const FAILED = /^Failed(?:: )?/u;

export const AgentRow = memo(function AgentRowView({
	agent,
	where,
	isHere = false,
	isIn = false,
	onPick,
}: {
	readonly agent: Agent;
	/** Said in the place of what it does: where it is, among those of other sectors. */
	readonly where?: string | undefined;
	readonly isHere?: boolean;
	/** Whether it stands below the cell it is in. */
	readonly isIn?: boolean;
	readonly onPick: (agent: Agent) => void;
}) {
	const does = useDoing(agent.id);
	const line = useLine(agent);
	return (
		<div className={styles.agent} data-in={isIn ? "" : undefined}>
			<Row
				end={
					<span className={styles.sign}>
						<StatusPill brief={true} does={does} id={agent.id} now="" />
					</span>
				}
				handle={{ "data-kurowire-here": agent.name }}
				icon={<FaceOf id={agent.id} tone={does.tone} />}
				isHere={isHere}
				line={where ?? line}
				name={agent.name}
				onPress={() => onPick(agent)}
			/>
		</div>
	);
});
