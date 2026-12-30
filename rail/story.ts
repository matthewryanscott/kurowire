// What goes on in a sector, told from what its agents do now. What one of them last reported is true for as long as the
// work it was said of goes on, or nobody has begun anything since; after that it is only what was said last. Of others than
// who said it, what is known is when each was last asked or answered. Pure.

import type { Doing } from "../kurowire.ts";
import type { Count, Plan, Report, TaskLine } from "../shapes.ts";
import { percent, plainWords } from "../words.ts";

/** An agent of the sector, as it does now. */
export interface Doer extends Doing {
	readonly id: string;
	readonly name: string;
	readonly plan?: Plan | undefined;
	/** The task it has in hand; `""`: none. */
	readonly task: string;
	/** When it was last asked for something or answered, and when it last answered; 0: never. */
	readonly askedAt: number;
	readonly answeredAt: number;
}
interface Given extends Pick<TaskLine, "state" | "at" | "endedAt"> {
	readonly from: string;
	readonly to: string;
}

/** What runs there without its agent. */
export interface Behind {
	readonly name: string;
	readonly at: number;
}

/** How a sector does, in one mark: what the person is needed for first, then what works. `""`: it rests. */
export type Mark = "failed" | "needs" | "working" | "running" | "waiting" | "answered" | "merged" | "";

export interface Line {
	/** Of what it is, for its colour: what the person is asked for, what goes on, or what only stands there. */
	readonly kind: "asks" | "ready" | "goes" | "rests";
	/** What stands before it: that somebody works, that something runs without its agent, or that it is merged. */
	readonly sign: "working" | "running" | "merged" | "";
	/** What comes before `text`, in the colour of its kind; `""`: nothing. */
	readonly lead: string;
	readonly text: string;
	/** Since when it goes on, or when it was; 0: that isn't said. */
	readonly since: number;
	/** All of it, for who points at it. */
	readonly title: string;
}

/** How far the work is, in steps that were counted. */
export interface Steps {
	readonly done: number;
	readonly of: number;
	/** What they are: `""` where only the agent who counted them knows. */
	readonly unit: string;
	readonly title: string;
}

export interface Story {
	readonly mark: Mark;
	/** What there is to say, what matters most first: one line, or two. */
	readonly lines: readonly Line[];
	/** `null`: nothing was counted, or that work is over. */
	readonly steps: Steps | null;
	/** Whether what was reported last is true still. */
	readonly stands: boolean;
}

export const line = (kind: Line["kind"], text: string, more: Partial<Line> = {}): Line => ({
	kind,
	sign: "",
	lead: "",
	text,
	since: 0,
	title: text,
	...more,
});
/** How many lines a sector has for what goes on there. */
const LINES = 2;

export function storyOf(
	{ report, count }: { readonly report: Report | null; readonly count?: Count | undefined },
	doers: readonly Doer[],
	tasks: readonly Given[],
	runs: readonly Behind[] = [],
): Story {
	const all = (...tones: readonly Doing["tone"][]) => doers.filter(({ tone }) => tones.includes(tone));
	const [working, waiting, fresh] = [all("working"), all("waiting"), all("answered")];
	const stands = report !== null && isTrue(report, doers, tasks);
	const said = stands ? report : null;
	const asks = [...needLines(all("needs", "failed")), ...(said?.state === "blocked" ? [saidLine(said)] : [])];
	const ready = said?.state === "review" || said?.state === "done" ? [saidLine(said)] : [];
	const goes = [
		...workLines(working, waiting, said),
		...runLines(runs),
		...(working.length > 0 ? [] : waitLines(waiting)),
	];
	const marks: readonly (readonly [Mark, boolean])[] = [
		["failed", all("failed").length > 0],
		["needs", asks.length > 0],
		["working", working.length > 0],
		["running", runs.length > 0],
		["waiting", waiting.length > 0],
		["answered", fresh.length + ready.length > 0],
	];
	const lines = [...asks, ...ready, ...goes].slice(0, LINES);
	return {
		mark: marks.find(([, is]) => is)?.[0] ?? "",
		lines: lines.length > 0 ? lines : [restLine(report, doers, fresh)],
		steps: stepsOf(count, doers, tasks) ?? tasksOf(doers, tasks),
		stands,
	};
}

/** What an agent counted, for as long as somebody is on that work: between two turns too, and while it waits. */
function stepsOf(count: Count | undefined, doers: readonly Doer[], tasks: readonly Given[]): Steps | null {
	const by = doers.find(({ id }) => id === count?.by);
	if (count === undefined || by === undefined) {
		return null;
	}
	const isThrough = count.done >= count.of && !["working", "waiting", "needs"].includes(by.tone);
	const isAnswered = tasks.some(
		({ to, at, endedAt }) => to === count.by && at <= count.at && endedAt !== null && endedAt >= count.at,
	);
	const { done, of } = count;
	return isThrough || isAnswered
		? null
		: { done, of, unit: "", title: `${done} of ${of} done, counted by ${by.name}${planned(by.plan, count)}` };
}

/** The steps counted, where they are those of a plan: a tick before what is done. */
const planned = (plan: Plan | undefined, { of }: Count): string =>
	plan === undefined || plan.steps.length !== of
		? ""
		: `\n${plan.steps.map((step, at) => `${at < plan.done ? "\u2713" : "\u00B7"} ${plainWords(step)}`).join("\n")}`;

/** What Kurowire counts by itself: the tasks agents of the sector gave or have, from when the first of those now open came. */
function tasksOf(doers: readonly Doer[], tasks: readonly Given[]): Steps | null {
	const here = new Set(doers.map(({ id }) => id));
	const all = tasks
		.filter(({ from, to, state }) => state !== "cancelled" && (here.has(from) || here.has(to)))
		.toSorted((a, b) => a.at - b.at);
	let round: Given[] = [];
	for (const task of all) {
		// Once all before it were over, it is other work that begins.
		if (round.every(({ endedAt }) => endedAt !== null && endedAt < task.at)) {
			round = [];
		}
		round.push(task);
	}
	const done = round.filter(({ state }) => state === "done").length;
	const isOpen = round.some(({ state }) => state === "open");
	return isOpen && round.length > 1
		? { done, of: round.length, unit: " tasks", title: `${done} of ${round.length} tasks answered` }
		: null;
}

function needLines(needs: readonly Doer[]): readonly Line[] {
	const [one] = needs;
	if (one === undefined) {
		return [];
	}
	const title = needs.map(({ name, words }) => `${name}: ${words}`).join("\n");
	const does = one.tone === "failed" ? "failed" : "needs you";
	return [line("asks", needs.length > 1 ? `${needs.length} need you` : `${one.name} ${does}`, { title })];
}

/** Who works, and on what. What one said of it itself says more than the task's name. */
function workLines(working: readonly Doer[], waiting: readonly Doer[], said: Report | null): readonly Line[] {
	const [one] = working;
	const sign = one === undefined ? "" : "working";
	const by = [...working, ...waiting].find(({ name }) => name === said?.by);
	if (said?.state === "working" && by !== undefined && (one === undefined || (one === by && working.length === 1))) {
		return [line("goes", `${by.name} · ${said.text}`, { title: titleOf(said), sign })];
	}
	if (one !== undefined && working.length === 1) {
		return [line("goes", one.task === "" ? `${one.name} at work` : `${one.name} · ${one.task}`, { sign })];
	}
	const each = working.map(({ name, task }) => (task === "" ? name : `${name}: ${task}`)).join("\n");
	const what = working.map(({ name, task }) => task || name).join(", ");
	return one === undefined ? [] : [line("goes", `${working.length} at work · ${what}`, { title: each, sign })];
}

/** What runs without its agent: the one begun first, by its name. */
function runLines(runs: readonly Behind[]): readonly Line[] {
	const [first, ...more] = runs.toSorted((a, b) => a.at - b.at);
	if (first === undefined) {
		return [];
	}
	const title = `In the background:\n${[first, ...more].map(({ name }) => name).join("\n")}`;
	return [
		line("goes", first.name, {
			lead: more.length === 0 ? "" : `${runs.length} run:`,
			since: first.at,
			title,
			sign: "running",
		}),
	];
}

/** Whom one waits on, as its card says it. */
function waitLines(waiting: readonly Doer[]): readonly Line[] {
	const [one] = waiting;
	if (one === undefined) {
		return [];
	}
	const title = waiting.map(({ name, words }) => `${name}: ${words}`).join("\n");
	return [line("rests", waiting.length > 1 ? `${waiting.length} waiting for others` : one.words, { title })];
}

/** What stands there while nothing goes on: a new answer, what was said last, or that nobody is at work. */
function restLine(report: Report | null, doers: readonly Doer[], fresh: readonly Doer[]): Line {
	const [one] = fresh;
	if (one !== undefined) {
		const text = fresh.length > 1 ? `${fresh.length} new answers` : `New answer from ${one.name}`;
		return line("ready", "", { lead: text, title: fresh.map(({ name }) => name).join(", ") });
	}
	if (report !== null) {
		return line("rests", `Last: ${report.text}`, { title: titleOf(report) });
	}
	return line("rests", doers.length === 0 ? "No agents" : "Nobody at work");
}

const STATE_WORDS = { working: "Working", blocked: "Blocked", review: "Ready to review", done: "Done" } as const;

const saidLine = (report: Report): Line =>
	line(report.state === "blocked" ? "asks" : "ready", report.text, {
		lead: STATE_WORDS[report.state],
		title: titleOf(report),
	});

/** Who said it, and how far it is by that one's own estimate. */
const titleOf = ({ by, text, state, progress }: Report): string =>
	`${by}: ${text}${state === "working" && progress !== null ? `\n${percent(progress)}% done, by its own estimate` : ""}`;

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
