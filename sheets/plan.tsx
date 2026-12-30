// All steps of an agent's plan, on a phone: what it was asked to do, how far it is, and what it left running meanwhile.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { CheckIcon } from "@earendil-works/pi-roam/v1/web";
import { Since } from "../clock.tsx";
import { Frame } from "../dialogs/frame.tsx";
import { useGlimpse } from "../glance/ended.ts";
import { GlanceFeed } from "../glance/feed.tsx";
import { useJob } from "../glance/job.tsx";
import { stepAt, usePlan } from "../glance/plan.tsx";
import shared from "../kurowire.module.css";
import { useDoing, useKurowire } from "../kurowire.ts";
import { StepsBar } from "../parts/steps-bar.tsx";
import { isRunning, nameIn } from "../runs/book.ts";
import type { Agent } from "../shapes.ts";
import { firstOf } from "../words.ts";
import styles from "./plan.module.css";

export function PlanSheet({ id, onClose }: { readonly id: SessionId; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const agent = data.agents.find((each) => each.id === id);
	return agent === undefined ? null : (
		<Frame low={true} name="plan" onClose={onClose} title={`${agent.name}'s plan`}>
			<Plan agent={agent} />
		</Frame>
	);
}

function Plan({ agent }: { readonly agent: Agent }) {
	const { book, data } = useKurowire();
	const plan = usePlan(agent);
	const job = useJob(agent);
	const behind = data.runs.filter((run) => run.session === agent.id && isRunning(run));
	return (
		<div className={styles.plan}>
			{/* Its card, which follows what it does, may be out of sight. */}
			<GlanceFeed id={agent.id} />
			{job === "" ? null : <p className={shared.muted}>{job}</p>}
			{plan === undefined ? (
				<p className={shared.muted}>It has no plan now: that work is over.</p>
			) : (
				<>
					<StepsBar done={plan.done} of={plan.steps.length} />
					<ol className={styles.steps}>
						{plan.steps.map((step, at) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place: two may say the same.
							<li aria-current={at === plan.done ? "step" : undefined} data-step={stepAt(at, plan)} key={at}>
								<i aria-hidden="true">{at < plan.done ? <CheckIcon /> : null}</i>
								<span>
									{step}
									{at === plan.done ? <Now id={agent.id} /> : null}
								</span>
							</li>
						))}
					</ol>
				</>
			)}
			{behind.length === 0 ? null : (
				<p className={shared.muted}>In the background: {firstOf(behind.map((run) => nameIn(book, run.id)))}</p>
			)}
		</div>
	);
}

/** What it does this minute, and for how long. */
function Now({ id }: { readonly id: SessionId }) {
	const { tone } = useDoing(id);
	const { now, stepAt: since } = useGlimpse(id);
	return tone !== "working" || now === "" ? null : (
		<small>
			{now} <Since since={since} />
		</small>
	);
}
