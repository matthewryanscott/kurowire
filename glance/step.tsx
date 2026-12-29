// What an agent at work does this minute, and how long it has been at that, once that is long: one that hangs is seen so.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { memo } from "react";
import { Since } from "../clock.tsx";
import type { Doing } from "../kurowire.ts";
import { HOUR, lasted, MINUTE } from "../time.ts";
import { useGlimpse } from "./ended.ts";
import styles from "./glance.module.css";

/** How long agent `id` has been at its present step; nothing in the first minute. */
export const StepTime = memo(function StepTimeView({ id }: { readonly id: SessionId }) {
	const { stepAt, inScript } = useGlimpse(id);
	return (
		<span
			className={styles.stepTime}
			data-kurowire-step-time=""
			title={inScript ? "How long its script has run" : "How long this step has taken"}
		>
			<Since after={MINUTE} since={stepAt} />
		</span>
	);
});

/** From when on a step is long enough to be told among many agents. */
const LONG_MINUTES = 5;
const stepWords = (ms: number) => `step ${ms < HOUR ? `${Math.floor(ms / MINUTE)}m` : lasted(ms)}`;

/** The same where many stand together: in words that say what it is the time of, once it is long. */
export const LongStep = memo(function LongStepView({ id }: { readonly id: SessionId }) {
	return (
		<Since after={LONG_MINUTES * MINUTE} className={styles.stepTime} say={stepWords} since={useGlimpse(id).stepAt} />
	);
});

/** What agent `id` does this minute; nothing while it doesn't work. */
export const Step = memo(function StepView({ id, tone }: { readonly id: SessionId; readonly tone: Doing["tone"] }) {
	const { now } = useGlimpse(id);
	return tone !== "working" || now === "" ? null : (
		<p className={styles.step} data-kurowire-step="" title={now}>
			<span className={styles.goes}>{now}</span>
			<StepTime id={id} />
		</p>
	);
});
