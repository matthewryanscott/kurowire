// An agent's plan, as it said it: a line in its card, how far it is and the step it is at, or all its steps.

import { CheckIcon, ExpandLessIcon, ExpandMoreIcon } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect, useState, useSyncExternalStore } from "react";
import { Since } from "../clock.tsx";
import { isPlanOpen, onCollapse, openPlan } from "../collapsed.ts";
import { useDoing, useStill } from "../kurowire.ts";
import { StepsBar } from "../parts/steps-bar.tsx";
import type { Agent } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import { useStatus } from "../stores/statuses.ts";
import { HOUR, lasted, MINUTE } from "../time.ts";
import glances from "./glance.module.css";
import styles from "./plan.module.css";
import { type Standing, standingOf } from "./plans.ts";

/** How the plan of `agent` stands; `undefined`: it has none, or that work is over. */
export function usePlan({ id, plan }: Agent): Standing | undefined {
	const { now, statuses } = useStill();
	const { tone } = useDoing(id);
	const { answeredAt } = useStatus(statuses, id);
	const all = useNow(now, ({ data }) => data.tasks);
	const [time, setTime] = useState(Date.now);
	const stands =
		plan === undefined || !statuses.knows(id)
			? undefined
			: standingOf(
					plan,
					{ tone, answeredAt },
					all.filter(({ to }) => to === id),
				);
	const until = stands?.until ?? 0;
	useEffect(() => {
		if (until === Number.POSITIVE_INFINITY) {
			return;
		}
		const wait = setTimeout(() => setTime(Date.now()), until - Date.now());
		return () => clearTimeout(wait);
	}, [until]);
	return until > time ? stands : undefined;
}

/** What stands before a step: a tick, the ring of what goes on, or a dot. */
function Sign({ at, plan: { done, look } }: { readonly at: number; readonly plan: Standing }) {
	if (at < done) {
		return <CheckIcon />;
	}
	return at === done && look === "goes" ? (
		<span className={`${glances.spinner} ${styles.ring}`} data-kurowire-ring="" />
	) : (
		<i />
	);
}

const stepAt = (at: number, { done }: Standing) => {
	if (at < done) {
		return "done";
	}
	return at === done ? "next" : "later";
};

const Steps = ({ plan }: { readonly plan: Standing }) => (
	<ol className={styles.steps}>
		{plan.steps.map((step, at) => (
			// biome-ignore lint/suspicious/noArrayIndexKey: a step is known by its place: two may say the same.
			<li aria-current={at === plan.done ? "step" : undefined} data-step={stepAt(at, plan)} key={at}>
				<span aria-hidden="true" className={styles.sign}>
					<Sign at={at} plan={plan} />
				</span>
				<span>{step}</span>
			</li>
		))}
	</ol>
);

/** When it last said so. */
const ago = (ms: number) => `${ms < HOUR ? `${Math.floor(ms / MINUTE)}m` : lasted(ms)} ago`;

/** In a card, and over what is read in a cell: one line; a press opens all of it. */
export const PlanLine = memo(function PlanLineView({ agent }: { readonly agent: Agent }) {
	const { id, name } = agent;
	const plan = usePlan(agent);
	const isOpen = useSyncExternalStore(onCollapse, () => isPlanOpen(id));
	if (plan === undefined) {
		return null;
	}
	const { steps, done, look, at } = plan;
	return (
		<section aria-label={`${name}'s plan`} className={styles.plan} data-kurowire-plan={look}>
			<button
				aria-expanded={isOpen}
				className={styles.line}
				onClick={() => openPlan(id, !isOpen)}
				onDoubleClick={(event) => event.stopPropagation()}
				onPointerDown={(event) => event.stopPropagation()}
				type="button"
			>
				<Summary isOpen={isOpen} plan={plan} />
				{look === "old" ? <Since after={MINUTE} className={styles.count} say={ago} since={at} /> : null}
				<span className={styles.bar}>
					<StepsBar done={done} of={steps.length} />
				</span>
				<span className={styles.count}>
					{done} of {steps.length}
				</span>
				{isOpen ? <ExpandLessIcon /> : <ExpandMoreIcon />}
			</button>
			{isOpen ? <Steps plan={plan} /> : null}
		</section>
	);
});

/** The step it is at; open, the steps say that themselves. */
function Summary({ plan, isOpen }: { readonly plan: Standing; readonly isOpen: boolean }) {
	const { steps, done, look } = plan;
	if (isOpen) {
		return <span className={styles.at}>Plan</span>;
	}
	const isDone = look === "done";
	return (
		<>
			<span aria-hidden="true" className={styles.sign}>
				<Sign at={isDone ? 0 : done} plan={plan} />
			</span>
			<span className={styles.at}>{isDone ? "All done" : steps[done]}</span>
		</>
	);
}

/** Where there is room for no more: the bar. A small card says how many too. */
export const PlanBar = memo(function PlanBarView({
	agent,
	counts = false,
}: {
	readonly agent: Agent;
	readonly counts?: boolean;
}) {
	const plan = usePlan(agent);
	if (plan === undefined) {
		return null;
	}
	const { steps, done, look } = plan;
	const said = `${done} of ${steps.length}`;
	return (
		<span
			aria-label={`Plan: ${said} done`}
			className={styles.small}
			data-kurowire-plan={look}
			role="img"
			title={counts ? steps.map((step, at) => `${at < done ? "\u2713" : "\u00B7"} ${step}`).join("\n") : undefined}
		>
			<StepsBar done={done} of={steps.length} />
			{counts ? <span className={styles.count}>{said}</span> : null}
		</span>
	);
});

/** All of it, for who points at an agent's row. */
export const PlanSteps = ({ agent }: { readonly agent: Agent }) => {
	const plan = usePlan(agent);
	return plan === undefined ? null : <Steps plan={plan} />;
};
