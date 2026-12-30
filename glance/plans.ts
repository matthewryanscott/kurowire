// How an agent's plan stands: never more than the agent said of it. Pure.

import type { Doing } from "../kurowire.ts";
import type { Plan, Task } from "../shapes.ts";
import { plainWords } from "../words.ts";

/** How long one sees a plan that is done, once its agent is through. */
const LINGERS = 6000;

/** Whether its agent said that there is more to do than it did, and nothing else since: it answered, and isn't done. */
export const isPartly = (plan: Plan | undefined): boolean =>
	plan !== undefined && plan.over !== true && plan.done < plan.steps.length;

export interface Standing {
	readonly steps: readonly string[];
	readonly done: number;
	/** `goes`: it is at the next step; `done`: all are; `old`: it was so when the agent last said. */
	readonly look: "goes" | "waits" | "done" | "old";
	readonly at: number;
	/** When it is gone; `Infinity`: nothing says so yet. */
	readonly until: number;
}

/** Plan `plan` of an agent that does `tone` and answered last at `answeredAt`; `tasks`: those it was given. */
export function standingOf(
	{ steps, done, at, over = false }: Plan,
	{ tone, answeredAt }: { readonly tone: Doing["tone"]; readonly answeredAt: number },
	tasks: readonly Pick<Task, "at" | "endedAt">[],
): Standing {
	const isBusy = tone === "working" || tone === "waiting" || tone === "needs";
	const isDone = done >= steps.length;
	const ended = tasks.find((task) => task.at <= at && task.endedAt !== null && task.endedAt >= at)?.endedAt ?? 0;
	const isThrough = ended > 0 || (isDone && !isBusy) || (over && (isDone || !isBusy));
	const until = isThrough ? Math.max(ended, at, isBusy ? 0 : answeredAt) + LINGERS : Number.POSITIVE_INFINITY;
	return { steps: steps.map(plainWords), done, at, until, look: lookOf() };

	function lookOf(): Standing["look"] {
		if (isDone) {
			return "done";
		}
		if (over || !isBusy) {
			return "old";
		}
		return tone === "working" ? "goes" : "waits";
	}
}
