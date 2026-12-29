// What an agent reports of its work: in a line, by steps it counted, or by those of its plan.

import { type EpochMs, invalid } from "@earendil-works/pi-roam/v1";
import type { Agent, Count, Plan, ReportState } from "../shapes.ts";

/** What it is called with. */
export interface Telling {
	readonly text?: string | undefined;
	readonly state?: ReportState | undefined;
	readonly steps?: readonly string[] | undefined;
	readonly done?: number | undefined;
	readonly of?: number | undefined;
}
/** The same with what follows from its plan. */
export interface Said {
	readonly text: string;
	readonly state: ReportState;
	readonly plan: Plan | undefined;
	readonly count: Count | undefined;
}

const refused = (why: string) => invalid("args", `kurowire: ${why}`);

/** What `me` says at `at`. What it leaves out is as its plan has it: the line is the step it is at. */
export function saidBy({ id, plan: before }: Agent, telling: Telling, at: EpochMs): Said {
	const { state = "working", done, of } = telling;
	const plan = planIn(before, telling, state, at);
	const text = telling.text ?? plan?.steps[Math.min(plan.done, plan.steps.length - 1)];
	if (text === undefined) {
		throw refused("say in `text` where the work stands: you have no plan it could be read from");
	}
	if (of !== undefined) {
		if (done === undefined || done > of) {
			throw refused("give done and of together, and no more done than there are steps");
		}
		return { text, state, plan, count: { done, of, by: id, at } };
	}
	const isTold = telling.steps !== undefined || done !== undefined;
	if (isTold && plan === undefined && done !== undefined) {
		throw refused("`done` counts the steps of your plan, and you have none: give `steps`, or `of` with it");
	}
	const count = isTold && plan !== undefined ? { done: plan.done, of: plan.steps.length, by: id, at } : undefined;
	return { text, state, plan, count };
}

/** Its plan from now on: a new one, the one it had with more of it done, or none. */
function planIn(
	before: Plan | undefined,
	{ steps, done, of }: Telling,
	state: ReportState,
	at: EpochMs,
): Plan | undefined {
	const all = steps ?? before?.steps ?? [];
	if (all.length === 0) {
		return;
	}
	// With `of` it counts something else.
	const marked = of === undefined ? done : undefined;
	if (marked !== undefined && marked > all.length) {
		throw refused(`your plan has ${all.length} steps, so no more than those are done`);
	}
	if (state === "done") {
		return { steps: [...all], done: all.length, at };
	}
	if (steps === undefined && marked === undefined) {
		return before;
	}
	return { steps: [...all], done: marked ?? 0, at };
}

/** `agent` with `plan`, or without one. */
export function planning({ plan: _before, ...agent }: Agent, plan: Plan | undefined): Agent {
	return plan === undefined ? agent : { ...agent, plan };
}
