// Putting words in front of an agent, and on the grid: messages, tasks and their answers. Each goes under a
// request id of its own, so one sent again after a restart is placed once.

import { ChordError, epochNow, type SessionId, sleep, type ThingId } from "@earendil-works/pi-roam/v1";
import type { InputAuthor } from "@earendil-works/pi-roam/v1/harness";
import { SessionControl } from "@earendil-works/pi-roam/v1/sessions";
import { markOf } from "./board/answers.ts";
import { agentOf, type Board } from "./board.ts";
import { Queue } from "./contract.ts";
import { inTurn } from "./lists.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { Root } from "./root.ts";
import type { Agent, Task, Traffic } from "./shapes.ts";
import { KurowireStore } from "./store.ts";
import { problemOf } from "./words.ts";

/** Kurowire itself, where no one agent speaks. */
export const kurowireAuthor = (name = "Kurowire"): InputAuthor => ({
	kind: "plugin",
	plugin: kurowirePlugin.name,
	name,
});
const agentAuthor = (agent: Agent): InputAuthor => ({ kind: "agent", session: agent.id, name: agent.name });

/** Something said to an agent. Under one `requestId` it is placed once, however often it is sent. */
interface Saying {
	readonly to: SessionId;
	readonly text: string;
	readonly author: InputAuthor;
	readonly requestId: string;
	/** While it works: read at its next step, or once it is done. */
	readonly whenBusy: "steer" | "followUp";
}

/** How often one is tried whose session can't be reached, and how long after the time before. */
const TRIES = { most: 20, after: 250 };

export async function say({ to, ...said }: Saying, root: Root): Promise<void> {
	for (let tried = 1; ; tried++) {
		try {
			// biome-ignore lint/performance/noAwaitInLoops: again only where it didn't get there.
			await (await root.get(SessionControl, { session: to })).send(said, root);
			return;
		} catch (error) {
			// One that was put away and is back already: its former worker is closing still.
			if (!(error instanceof ChordError && error.code === "unavailable") || tried === TRIES.most) {
				throw error;
			}
			await sleep(TRIES.after, root);
		}
	}
}

/** The most letters of what went between two agents that the grid shows, and of an answer that is brought back. */
const SHOWN = 300;
const RESULT = 200_000;

const requestOf = (id: string) => `kurowire:${id}`;
const offOf = (id: string) => `kurowire:off:${id}`;
const backOf = ({ id, batch }: Pick<Task, "id" | "batch">) => `kurowire:back:${batch ?? id}`;

/**
 * What Pi knows a task by with its taker, and its answer with who gave it: there it stands under whoever said it
 * (`send` of Pi's `SessionControl`). An answer is the taker's, or Kurowire's own. `off`: that it was taken back.
 */
export const requestsOf = (task: Pick<Task, "id" | "batch" | "from" | "to">) => ({
	task: `inputs:agent:${task.from}:${requestOf(task.id)}`,
	off: `inputs:plugin:${kurowirePlugin.name}:${offOf(task.id)}`,
	back: [`inputs:agent:${task.to}:${backOf(task)}`, `inputs:plugin:${kurowirePlugin.name}:${backOf(task)}`],
});

export async function show(grid: ThingId, traffic: Omit<Traffic, "at">, root: Root): Promise<void> {
	const text = traffic.text.length > SHOWN ? `${traffic.text.slice(0, SHOWN - 1)}…` : traffic.text;
	await (await root.get(KurowireStore, {})).note({ grid, traffic: { ...traffic, text, at: epochNow() } }, root);
}

/** What the taker of `task` reads. */
const taskText = (task: Task) => `${markOf(task.id)} ${task.title}\n\n${task.details}`;

/**
 * Gives `tasks` to their takers. One at work reads them once that is done: all that wait by then, together, and answers
 * them in one.
 */
export async function give(grid: ThingId, from: Agent, tasks: readonly Task[], root: Root): Promise<void> {
	const store = await root.get(KurowireStore, {});
	// Written first: the engine watches for the answer before there can be one.
	await store.putTasks({ grid, tasks: [...tasks], delivered: false }, root);
	await Promise.all(
		tasks.map(async (task) => {
			const { id, to, title } = task;
			try {
				await say(
					{
						to,
						text: taskText(task),
						author: agentAuthor(from),
						requestId: requestOf(id),
						whenBusy: "followUp",
					},
					root,
				);
				await show(grid, { id, kind: "task", from: from.id, to, text: title }, root);
			} catch (error) {
				const failed = ended(task, "failed", `It couldn't be given: ${problemOf(error)}`);
				await store.putTasks({ grid, tasks: [failed], delivered: false }, root);
			}
		}),
	);
}

/** How a task ends. */
export type End = Exclude<Task["state"], "open">;

export const ended = (task: Task, state: End, result: string): Task => ({
	...task,
	state,
	result: result.slice(0, RESULT),
	endedAt: epochNow(),
});

/**
 * Lets the taker of `task` know that it was taken back. One that hasn't read it never will; any other is told, at its next
 * step while it works. It isn't stopped: that would end its other work too, and what a person talks about with it.
 */
export async function callOff(task: Task, root: Root): Promise<void> {
	const { id, to } = task;
	if (await (await root.get(Queue, { session: to })).withdraw({ mark: markOf(id) }, root)) {
		return;
	}
	// Said by Kurowire: from who gave the task it would end the answer to another one of theirs.
	const author = kurowireAuthor();
	await say({ to, text: `[${headOf(task)}]\n\n${CALLED_OFF}`, author, requestId: offOf(id), whenBusy: "steer" }, root);
}
const CALLED_OFF =
	"This task was taken back from you. Nobody waits for its answer any more, and what you say to it reaches nobody. " +
	"What you changed for it so far stays as it is. Anything else you were asked still stands.";

/** Brings the answers of `tasks`, one or a whole batch, back to who gave them, and notes them delivered. */
export async function bringBack(grid: ThingId, board: Board, tasks: readonly Task[], root: Root): Promise<void> {
	const [first] = tasks;
	if (first === undefined) {
		return;
	}
	// Who gave it may have left the grid meanwhile: nobody waits for it.
	if (agentOf(board, first.from) !== undefined) {
		const { text, author } = tasks.length === 1 ? answerOf(first, board) : answersOf(tasks, board);
		const requestId = backOf(first);
		await say({ to: first.from, text, author, requestId, whenBusy: "steer" }, root);
		await inTurn(tasks, (task) => show(grid, broughtBack(task), root));
	}
	await (await root.get(KurowireStore, {})).putTasks({ grid, tasks: [...tasks], delivered: true }, root);
}

/** One answer, from whoever gave it. */
function answerOf(task: Task, board: Board): Pick<Saying, "text" | "author"> {
	const taker = agentOf(board, task.to);
	return {
		text: `[${headOf(task)}]\n\n${task.result}`,
		author: taker === undefined ? kurowireAuthor() : agentAuthor(taker),
	};
}

/** The answers of a batch, together. */
function answersOf(tasks: readonly Task[], board: Board): Pick<Saying, "text" | "author"> {
	const nameOf = (id: string) => agentOf(board, id)?.name ?? "An agent no longer here";
	const all = tasks.map((task) => `## [${headOf(task)}] from ${nameOf(task.to)}\n\n${task.result}`);
	return {
		text: `All ${tasks.length} tasks of this batch are back.\n\n${all.join("\n\n")}`,
		author: kurowireAuthor(),
	};
}

/** What the grid shows of an answer on its way back. */
const broughtBack = ({ id, from, to, state, title, result }: Task): Omit<Traffic, "at"> => ({
	id: `${id}:back`,
	from: to,
	to: from,
	...(state === "done" ? { kind: "result", text: title } : { kind: "failed", text: `${title}: ${result}` }),
});

const CAME: Record<Task["state"], string> = {
	open: "Cancelled:",
	done: "Answer to",
	failed: "No answer to",
	cancelled: "Cancelled:",
};
const headOf = ({ state, id, title }: Task) => `${CAME[state]} task ${id}: ${title}`;

/** An id is written in this many different letters; so many of them say when it was made, the others are by chance. */
const LETTERS = 36;
const ID = { time: 6, chance: 2 };

let latest = 0;
/**
 * A short id nothing else has. Asked twice in one millisecond, it goes on by one: of two tasks given out together with
 * one id, the first would be lost under the second.
 */
export function newId(): string {
	latest = Math.max(latest + 1, epochNow());
	const chance = Math.floor(Math.random() * LETTERS ** ID.chance);
	const time = latest % LETTERS ** ID.time;
	return `${time.toString(LETTERS)}${chance.toString(LETTERS).padStart(ID.chance, "0")}`;
}
