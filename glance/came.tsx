// What came of what an agent was asked, for a card seen from afar that has room for more than who it is: who needs one asks it
// there, one at work has its plan, one that failed says why, and any other how what it said last begins.

import { CheckIcon, useRequest } from "@earendil-works/pi-roam/v1/web";
import { type CSSProperties, memo } from "react";
import type { Doing } from "../kurowire.ts";
import { useOpenAsked } from "../questions/held.ts";
import { useAsking } from "../questions/here.tsx";
import type { Matter } from "../questions/kept.ts";
import type { Agent } from "../shapes.ts";
import { FULL } from "../stores/levels.ts";
import { plainWords } from "../words.ts";
import styles from "./came.module.css";
import { useLast } from "./ended.ts";
import { stepAt, usePlan } from "./plan.tsx";
import type { Standing } from "./plans.ts";
import { rests, useSays } from "./says.ts";

/** Whether an agent that does so has more to say than a line. */
type Came = "question" | "plan" | "answer" | "why" | undefined;

/** What agent `agent` has to say of it; `undefined`: no more than a line, what it does this minute or how it does. */
export function useCame(agent: Agent, does: Doing): Came {
	const plan = usePlan(agent);
	const last = useLast(agent.id);
	if (does.tone === "needs") {
		return "question";
	}
	if (does.tone === "failed") {
		return "why";
	}
	if (rests(does)) {
		return last === "" ? undefined : "answer";
	}
	return plan === undefined ? undefined : "plan";
}
/** How many lines that may take: all that are left, or `least`. */
export const linesFor = (came: Came, least: number): number => (came === undefined ? least : FULL);

/** `lines`: how many have room; with none it isn't there, and asks for nothing. */
export const CameOf = memo(function CameOfView({
	agent,
	does,
	came,
	lines,
}: {
	readonly agent: Agent;
	readonly does: Doing;
	readonly came: Came;
	readonly lines: number;
}) {
	if (lines === 0) {
		return null;
	}
	switch (came) {
		case "question":
			return <Question agent={agent} does={does} lines={lines} />;
		case "plan":
			return <Plan agent={agent} lines={lines} />;
		default:
			return <Says agent={agent} does={does} lines={lines} />;
	}
});

const Words = ({
	tone,
	lines,
	children,
}: {
	readonly tone: Doing["tone"] | "quiet";
	readonly lines: number;
	readonly children: string;
}) => (
	<p className={styles.came} data-comes="" data-tone={tone} style={{ "--lines": lines } as CSSProperties}>
		{children}
	</p>
);

interface Shown {
	readonly agent: Agent;
	readonly does: Doing;
	readonly lines: number;
}

function Says({ agent, does, lines }: Shown) {
	const says = useSays(agent, does);
	const last = useLast(agent.id);
	return (
		// How it does, in a word, is no more than its sign says already.
		<Words lines={lines} tone={rests(does) && last === "" ? "quiet" : does.tone}>
			{(rests(does) && last) || says}
		</Words>
	);
}

/** What it asks in its own words, as far as that is open. Pi has those, for whoever may answer; anybody else reads what it is about. */
function Question({ agent, does, lines }: Shown) {
	const { open, may } = useOpenAsked(agent.id);
	const first = open.find(({ waits }) => waits) ?? open[0];
	const { shown } = useRequest(may ? first?.id : undefined);
	const about = useAsking(agent.id)?.words ?? does.words;
	const { questions = [] } = (shown?.available === true ? shown.input : {}) as Partial<Matter>;
	const words = questions
		.filter((_, at) => first?.left.includes(at))
		.map(({ question }) => plainWords(question))
		.join(" · ");
	return (
		<Words lines={lines} tone={does.tone}>
			{words || about}
		</Words>
	);
}

/** The steps around the one it is at, as many as have room. */
function Plan({ agent, lines }: Pick<Shown, "agent" | "lines">) {
	const plan = usePlan(agent);
	return plan === undefined ? null : <Steps lines={lines} plan={plan} />;
}
const Steps = ({ plan, lines }: { readonly plan: Standing; readonly lines: number }) => {
	// The one it is at is always among them, and with room for three the one before it.
	const before = lines > 2 ? 1 : 0;
	const from = Math.max(0, Math.min(plan.done - before, plan.steps.length - lines));
	return (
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
	);
};
