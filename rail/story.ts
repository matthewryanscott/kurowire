// What goes on in a sector, told from what its agents do now. What one of them last reported is true for as long as the
// work it was said of goes on, or nobody has begun anything since; after that it is only what was said last. When a run
// began isn't written down anywhere: what is known is when each agent was last asked or answered, and its tasks. Pure.

import type { Doing } from "../kurowire.ts";
import type { Report, Task } from "../shapes.ts";

/** An agent of the sector, as it does now. */
export interface Doer extends Doing {
	readonly id: string;
	readonly name: string;
	/** The task it has in hand; `""`: none. */
	readonly task: string;
	/** When it was last asked for something or answered, and when it last answered; 0: never. */
	readonly askedAt: number;
	readonly answeredAt: number;
}
interface Given extends Pick<Task, "state" | "at" | "endedAt"> {
	readonly from: string;
	readonly to: string;
}

export interface Story {
	/** What goes on, in a line. */
	readonly now: string;
	readonly working: boolean;
	readonly waiting: boolean;
	/** How many need the person, and how many have an answer for them. */
	readonly needs: number;
	readonly fresh: number;
	/** Whether what was reported last is true still. */
	readonly stands: boolean;
}

export function storyOf(report: Report | null, doers: readonly Doer[], tasks: readonly Given[]): Story {
	const all = (...tones: readonly Doing["tone"][]) => doers.filter(({ tone }) => tones.includes(tone));
	const [working, waiting, needs] = [all("working"), all("waiting"), all("needs", "failed")];
	const work = needs.length > 0 && working.length > 0 ? `${working.length} at work` : workWords(working);
	const parts = [needWords(needs), work || waitWords(waiting)].filter((words) => words !== "");
	return {
		now: parts.join(" · ") || "Nobody at work",
		working: working.length > 0,
		waiting: waiting.length > 0,
		needs: needs.length,
		fresh: all("answered").length,
		stands: report !== null && isTrue(report, doers, tasks),
	};
}

function workWords(working: readonly Doer[]): string {
	const [one] = working;
	if (one !== undefined && working.length === 1) {
		return one.task === "" ? `${one.name} at work` : `${one.name} · ${one.task}`;
	}
	return one === undefined
		? ""
		: `${working.length} at work · ${working.map(({ name, task }) => task || name).join(", ")}`;
}
/** Whom one waits on, as its card says it. */
const waitWords = (waiting: readonly Doer[]) =>
	waiting.length > 1 ? `${waiting.length} waiting for others` : (waiting[0]?.words ?? "");
function needWords(needs: readonly Doer[]): string {
	const [one] = needs;
	if (one === undefined) {
		return "";
	}
	return needs.length > 1
		? `${needs.length} need you`
		: `${one.name} ${one.tone === "failed" ? "failed" : "needs you"}`;
}

function isTrue({ state, by, at }: Report, doers: readonly Doer[], tasks: readonly Given[]): boolean {
	const author = doers.find(({ name }) => name === by);
	const atItStill = author !== undefined && isAtItStill(author, at, tasks);
	if (state === "working") {
		return atItStill && ["working", "waiting"].includes(author.tone);
	}
	// Others at work beside it don't end what one needs: that one goes on, or somebody reports anew.
	if (author !== undefined && hasGoneOn(author, atItStill, at, tasks)) {
		return false;
	}
	// Nothing is ready, or done, while somebody is at it, or once somebody else was.
	return state === "blocked" || !doers.some((one) => one.tone === "working" || (one !== author && wasAsked(one, at)));
}

/** Whether who reported at `at` has begun anything since. Its next answer says nothing: that ends the run it said so in. */
const hasGoneOn = ({ id, tone, answeredAt }: Doer, atItStill: boolean, at: number, tasks: readonly Given[]) =>
	(tone === "working" && !atItStill) || tasks.some((task) => task.to === id && task.at > at && task.at <= answeredAt);

/** Whether `agent` was at anything since `at`: it answered, or its run was cut short. */
const wasAsked = ({ tone, askedAt, answeredAt }: Doer, at: number) =>
	answeredAt > at || (["needs", "failed", "stopped"].includes(tone) && askedAt > at);

/** Whether `agent`, who reported at `at`, is at that work still: what it says while a helper has a task of its ends nothing. */
const isAtItStill = ({ id, answeredAt }: Doer, at: number, tasks: readonly Given[]) =>
	answeredAt <= at ||
	tasks.some(
		(task) => task.from === id && task.at <= answeredAt && (task.endedAt === null || task.endedAt >= answeredAt),
	);
