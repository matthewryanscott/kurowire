// What goes on in a sector, told from what its agents do now. What one of them last reported is true for as long as the
// work it was said of goes on, or nobody has begun anything since; after that it is only what was said last. Pure.

import type { Doing } from "../kurowire.ts";
import type { Report, Task } from "../shapes.ts";

/** An agent of the sector, as it does now. */
export interface Doer extends Doing {
	readonly id: string;
	readonly name: string;
	/** The task it has in hand; `""`: none. */
	readonly task: string;
	/** When it was last asked for something, and when it last answered; 0: never. */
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
		stands: report !== null && isTrue(report, working, waiting, tasks),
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

function isTrue(
	{ state, by, at }: Report,
	working: readonly Doer[],
	waiting: readonly Doer[],
	tasks: readonly Given[],
): boolean {
	const busy = [...working, ...waiting];
	const author = busy.find(({ name }) => name === by);
	/** Whether `agent`, who reported, is at that work still: what it says while a helper has a task of its ends nothing. */
	const goesOn = ({ id, answeredAt }: Doer) =>
		answeredAt <= at ||
		tasks.some(
			(task) => task.from === id && task.at <= answeredAt && (task.endedAt === null || task.endedAt >= answeredAt),
		);
	/** Whether what `agent` does now was under way as that was said. */
	const wasOn = ({ id, askedAt }: Doer) =>
		askedAt <= at ||
		tasks.some((task) => task.state === "open" && [task.from, task.to].includes(id) && task.at <= at);
	if (state === "working") {
		return author !== undefined && goesOn(author);
	}
	// Others at work beside it don't end what one needs: that one goes on, or somebody reports anew.
	if (state === "blocked") {
		return author === undefined || goesOn(author);
	}
	// Nothing is ready, or done, while somebody is at it.
	if (working.length > 0) {
		return false;
	}
	return busy.every((agent) => (agent === author ? goesOn(agent) : wasOn(agent)));
}
