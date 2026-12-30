// The conversation of the agent opened in a cell, beside the rows.

import { IconButton } from "@earendil-works/elanor-react";
import { CloseIcon, OpenInFullIcon } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect } from "react";
import cards from "../cards/cards.module.css";
import { Either } from "../cards/either.tsx";
import { Hint } from "../controls/hint.tsx";
import { RoleTag } from "../glance/face.tsx";
import { Job } from "../glance/job.tsx";
import { PlanLine } from "../glance/plan.tsx";
import { useDoing, useStill } from "../kurowire.ts";
import { onPress } from "../press.ts";
import type { Agent } from "../shapes.ts";
import { useLive } from "../stores/live.ts";
import styles from "./cells.module.css";

export const Reader = memo(function ReaderView({
	agent,
	cell,
	isFar,
	reads,
}: {
	readonly agent: Agent;
	readonly cell: string;
	readonly isFar: boolean;
	readonly reads: boolean;
}) {
	const { acts, live } = useStill();
	const shows = useLive(live, agent.id);
	const does = useDoing(agent.id);
	useEffect(() => live.want(agent.id, reads), [live, agent.id, reads]);
	useEffect(() => () => live.drop(agent.id), [live, agent.id]);
	const job = <Job agent={agent} working={does.tone === "working"} />;
	return (
		<div
			className={styles.reader}
			data-far={isFar ? "" : undefined}
			data-kurowire-card={agent.id}
			data-kurowire-name={agent.name}
			data-kurowire-reader=""
			{...onPress((event) => (event.button === 0 && !isFar ? acts.pressUndrawn(agent.id, event) : undefined))}
		>
			<header className={styles.readerHead}>
				<strong>{agent.name}</strong>
				<RoleTag agent={agent} />
				<i />
				<Hint label="Open large" of="focus" soon={true}>
					<IconButton aria-label={`Open ${agent.name} large`} onClick={() => acts.focus(agent.id)}>
						<OpenInFullIcon />
					</IconButton>
				</Hint>
				<Hint label="Close" soon={true}>
					<IconButton
						aria-label={`Close ${agent.name}'s conversation`}
						data-kurowire-reader-close=""
						onClick={() => acts.read(cell, undefined)}
					>
						<CloseIcon />
					</IconButton>
				</Hint>
			</header>
			<PlanLine agent={agent} />
			{shows === "shown" || isFar ? null : <div className={styles.coming}>{job}</div>}
			<div className={cards.body} data-kurowire-scrolls="" data-shows={shows}>
				{shows === "none" ? null : (
					<Either id={agent.id} isSeen={shows === "shown" && !isFar}>
						<div className={styles.coming}>{job}</div>
					</Either>
				)}
			</div>
		</div>
	);
});
