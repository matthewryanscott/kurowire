// An agent as a row of a sheet: its face, its name, what it does now or wants of the person, and how it does as a sign.

import { memo } from "react";
import { PillView } from "../glance/pill.tsx";
import { Kuro } from "../kuro.tsx";
import { flag } from "../parts/flag.ts";
import type { Agent } from "../shapes.ts";
import styles from "./agent-row.module.css";
import { type Facts, useFacts } from "./facts.ts";
import { Row } from "./row.tsx";

interface Given {
	readonly agent: Agent;
	/** Said in the place of what it does: where it is, among those of other sectors. */
	readonly where?: string | undefined;
	readonly isHere?: boolean;
	/** Whether it stands below the cell it is in. */
	readonly isIn?: boolean;
	readonly onPick: (agent: Agent) => void;
}

/** One that listens for itself. */
const AgentRow = memo(function AgentRowView(given: Given) {
	return <AgentLine {...given} facts={useFacts(given.agent)} />;
});

/** One of hundreds: `facts` is told it. */
const AgentLine = memo(function AgentLineView({
	agent,
	facts: { mood, pill, title, lead, line },
	where,
	isHere = false,
	isIn = false,
	onPick,
}: Given & { readonly facts: Facts }) {
	const says =
		lead === "" ? (
			line
		) : (
			<>
				<b className={styles[pill.look]}>{lead}</b> {line}
			</>
		);
	return (
		<li className={styles.agent} data-in={flag(isIn)}>
			<Row
				end={
					<span className={styles.sign}>
						{/* What is new stands under a heading that says so. */}
						<PillView brief={true} fresh={false} pill={pill} title={title} />
					</span>
				}
				handle={{ "data-kurowire-here": agent.name }}
				icon={<Kuro mood={mood} />}
				isHere={isHere}
				line={where ?? says}
				name={agent.name}
				onPress={() => onPick(agent)}
			/>
		</li>
	);
});

/** An agent: told what is said of it, or listening for itself. */
export const OneAgent = ({ facts, ...given }: Given & { readonly facts: Facts | undefined }) =>
	facts === undefined ? <AgentRow {...given} /> : <AgentLine {...given} facts={facts} />;
