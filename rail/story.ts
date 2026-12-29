// What goes on in a sector, told from what its agents do now. What one of them last reported is true for as long as the
// work it was said of goes on, or nobody has begun anything since; after that it is only what was said last. Of others than
// who said it, what is known is when each was last asked or answered. Pure.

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

/** What runs there without its agent. */
export interface Behind {
	readonly name: string;
	readonly at: number;
}

export interface Story {
	/** What its agents do, in a line; `""`: nothing, and something runs without them. */
	readonly now: string;
	readonly working: boolean;
	readonly waiting: boolean;
	/** What runs without its agent, the first begun by its name, and since when that does; `""` and 0: nothing does. */
	readonly runs: string;
	readonly behind: number;
	/** How many need the person, and how many have an answer for them. */
	readonly needs: number;
	readonly fresh: number;
	/** Whether what was reported last is true still. */
	readonly stands: boolean;
}

export function storyOf(
	report: Report | null,
	doers: readonly Doer[],
	tasks: readonly Given[],
	runs: readonly Behind[] = [],
): Story {
	const all = (...tones: readonly Doing["tone"][]) => doers.filter(({ tone }) => tones.includes(tone));
	const [working, waiting, needs] = [all("working"), all("waiting"), all("needs", "failed")];
	const work = needs.length > 0 && working.length > 0 ? `${working.length} at work` : workWords(working);
	const [first] = runs.toSorted((a, b) => a.at - b.at);
	const parts = [needWords(needs), work || waitWords(waiting)].filter((words) => words !== "");
	return {
		now: parts.join(" · ") || (first === undefined ? "Nobody at work" : ""),
		working: working.length > 0,
		waiting: waiting.length > 0,
		runs: first === undefined ? "" : `${first.name}${runs.length > 1 ? ` +${runs.length - 1}` : ""}`,
		behind: first?.at ?? 0,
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

function isTrue({ state, by, at, over }: Report, doers: readonly Doer[], tasks: readonly Given[]): boolean {
	const author = doers.find(({ name }) => name === by);
	if (over === true) {
		return false;
	}
	if (state === "working") {
		return author !== undefined && ["working", "waiting"].includes(author.tone) && isAtItStill(author, at, tasks);
	}
	// Others at work beside it don't end what one needs, but nothing is ready, or done, while somebody is at it, or once
	// somebody else was. Who said so says itself that it goes on (`going-on.ts`).
	return state === "blocked" || !doers.some((one) => one.tone === "working" || (one !== author && wasAsked(one, at)));
}

/** Whether `agent` was at anything since `at`: it answered, or its run was cut short. */
const wasAsked = ({ tone, askedAt, answeredAt }: Doer, at: number) =>
	answeredAt > at || (["needs", "failed", "stopped"].includes(tone) && askedAt > at);

/** Whether `agent`, who reported at `at`, is at that work still: what it says while a helper has a task of its ends nothing. */
const isAtItStill = ({ id, answeredAt }: Doer, at: number, tasks: readonly Given[]) =>
	answeredAt <= at ||
	tasks.some(
		(task) => task.from === id && task.at <= answeredAt && (task.endedAt === null || task.endedAt >= answeredAt),
	);
