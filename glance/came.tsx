// What came of what an agent was asked, for a card seen from afar that has room for more than who it is: who needs one asks it
// there, one at work has its plan and what it said last, one that failed says why, and any other how its answer begins.

import { CheckIcon } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, memo, type ReactNode, useMemo } from "react";
import { type Doing, useStill } from "../kurowire.ts";
import type { Agent } from "../shapes.ts";
import { Beginning } from "../starts/beginning.tsx";
import { blocksOf, runOn } from "../starts/blocks.ts";
import { fillingOf } from "../starts/setting.ts";
import { insideOn, LINE, STEP } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { Asks } from "./answers.tsx";
import styles from "./came.module.css";
import { useLast, useLastBlocks, useSaid } from "./ended.ts";
import { stepAt, usePlan } from "./plan.tsx";
import { useQuestion } from "./question.ts";
import { useRoom } from "./room.ts";
import { rests } from "./says.ts";

/** Whether an agent that does so has more to say than a line. */
type Came = "question" | "plan" | "answer" | "why" | "said" | undefined;

/** What agent `agent` has to say of it; `undefined`: no more than what it does this minute or how it does. */
export function useCame(agent: Agent, does: Doing): Came {
	const plan = usePlan(agent);
	const last = useLast(agent.id);
	const said = useSaid(agent.id);
	if (does.tone === "needs") {
		return "question";
	}
	if (does.tone === "failed") {
		return "why";
	}
	if (rests(does)) {
		return last === "" ? undefined : "answer";
	}
	return (plan !== undefined && "plan") || (said === "" ? undefined : "said");
}

interface Shown {
	readonly agent: Agent;
	readonly does: Doing;
	/** How much room there is, as many times as its letters are large. */
	readonly high: number;
}
/** `children`: what stands below its steps, before what it said last. */
export const CameOf = memo(function CameOfView({
	came,
	children,
	...shown
}: Shown & { readonly came: Came; readonly children?: ReactNode }) {
	const { camera } = useStill();
	switch (shown.high === 0 ? undefined : came) {
		// It is answered right there, but on a phone.
		case "question":
			return camera.isLaid ? <Question {...shown} /> : <Asks {...shown} />;
		case "plan":
			return <Plan {...shown}>{children}</Plan>;
		case "answer":
			return <Answer {...shown} />;
		case "said":
			return (
				<>
					{children}
					<Said {...shown} />
				</>
			);
		case "why":
			return <Words {...shown}>{shown.does.words}</Words>;
		default:
			return children;
	}
});

const Words = ({ does, high, children }: Shown & { readonly children: string }) => (
	<div
		className={styles.words}
		data-comes=""
		data-tone={does.tone}
		style={{ "--lines": Math.floor(high / LINE) } as CSSProperties}
	>
		{children}
	</div>
);
const Question = (shown: Shown) => <Words {...shown}>{useQuestion(shown.agent, shown.does)}</Words>;

/** Its answer as it is set, down to its foot. */
function Answer({ agent: { id } }: Shown) {
	const blocks = useLastBlocks(id);
	const most = useRoom(id, 0, (size, from) => fillingOf(blocks, insideOn(size, from, measures().corners.card)));
	const shown = useMemo(() => blocks.slice(0, most), [blocks, most]);
	return (
		<div className={styles.answer} data-comes="">
			<Beginning blocks={shown} />
		</div>
	);
}

/** So many lines of what it said last stand there at least and at most, and what is clear above them. */
const LAST = { least: 2, most: 3, above: 1.44 };
/** The last it said, in a few lines: on the way, or before it began to wait. */
function Said({ agent: { id }, high }: Shown) {
	const said = useSaid(id);
	const blocks = useMemo(() => runOn(blocksOf(said)), [said]);
	const lines = Math.min(LAST.most, Math.floor((high - LAST.above) / LINE));
	return lines < LAST.least || blocks.length === 0 ? null : (
		<div className={styles.said} data-comes="" data-kurowire-said="" style={{ "--lines": lines } as CSSProperties}>
			<Beginning blocks={blocks} isQuiet={true} />
		</div>
	);
}

/** So many steps at most: those around the one it is at. */
const STEPS = 5;
/** Its steps, as many as have room; and where some is left, what it said last below them. */
function Plan({ children, ...shown }: Shown & { readonly children: ReactNode }) {
	const plan = usePlan(shown.agent);
	if (plan === undefined) {
		return children;
	}
	const lines = Math.min(STEPS, Math.floor(shown.high / STEP), plan.steps.length);
	// The one it is at is always among them, and with room for three the one before it; and as many as have room.
	const before = lines > 2 ? 1 : 0;
	const from = Math.max(0, Math.min(plan.done - before, plan.steps.length - lines));
	return (
		<>
			<ol className={styles.steps} data-comes="">
				{plan.steps.slice(from, from + lines).map((step, n) => {
					const at = from + n;
					const stands = stepAt(at, plan);
					return (
						<li data-step={stands} key={at}>
							{stands === "done" ? <CheckIcon /> : <i />}
							<span>{step}</span>
						</li>
					);
				})}
			</ol>
			{children}
			<Said {...shown} high={shown.high - lines * STEP} />
		</>
	);
}
