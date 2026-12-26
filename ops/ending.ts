// Whose work an operator may end, by a stop or by putting an agent away: that of an agent it spawned, or one that is on a
// task it gave, and never what a person asked for, or what nobody can tell the beginning of. A person may end any.

import { forbidden } from "@earendil-works/pi-roam/v1";
import { markOf } from "../board/answers.ts";
import { PERSON, UNKNOWN } from "../board/matters.ts";
import { agentOf, type Board } from "../board.ts";
import { giveAgain, ended as over } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import type { Agent, Task } from "../shapes.ts";
import { KurowireStore, liveTasks, openTasks } from "../store.ts";
import { stop } from "./agents.ts";
import type { Actor, Site } from "./site.ts";
import { workOf } from "./whose.ts";

const ELSE = "You can message it, or tell the person";
const FOR_PERSON = `It is on something a person asked for, or they wrote to it since. ${ELSE}`;
const NOBODY_KNOWS = `It can't be told what its work began with, so it may be a person's. ${ELSE}`;
const NOT_YOURS = `You didn't spawn it, and it is on something you didn't give it. ${ELSE}`;

/** What stands against ending work that began with `matters`, whoever gave it; `""`: nothing. */
function againstEnding(matters: ReadonlySet<string>): string {
	if (matters.has(PERSON)) {
		return FOR_PERSON;
	}
	return matters.has(UNKNOWN) ? NOBODY_KNOWS : "";
}

/**
 * Ends the runs of `agents`, as far as `actor` may: who was stopped, whom it left and why, and the tasks that waited for
 * those stopped, which they take up next. A person's stop takes these along, as in Pi.
 */
export async function stopAll(
	{ grid, root }: Site,
	{ operator }: Actor,
	board: Pick<Board, "agents">,
	agents: readonly Agent[],
) {
	const looked = await Promise.all(
		agents.map(async (agent) => ({
			agent,
			...(operator === null ? { why: "", on: [], queued: [] } : await againstStop(operator, agent, root)),
		})),
	);
	const may = looked.filter(({ why }) => why === "");
	const ended = await Promise.all(may.map(({ agent }) => stop(agent.id, root).catch(() => false)));
	const stopped = may.filter((_one, at) => ended[at]);
	const store = await root.get(KurowireStore, {});
	const next: { name: string; task: string; from: string }[] = [];
	await inTurn(stopped, async ({ agent, on, queued }) => {
		// At once: it goes on with something else, and what it says to that is no answer to these.
		const tasks = on.map((task) => over(task, "cancelled", "The agent was stopped while it worked on it."));
		await store.putTasks({ grid, tasks, delivered: false }, root);
		await inTurn(queued, async (task) => {
			const from = agentOf(board, task.from);
			if (from !== undefined) {
				await giveAgain(from, task, root);
				next.push({ name: agent.name, task: task.title, from: from.name });
			}
		});
	});
	return {
		stopped: stopped.map(({ agent }) => agent.name),
		left: looked.flatMap(({ agent, why }) => (why === "" ? [] : [{ name: agent.name, why }])),
		next,
	};
}

/** Why operator `me` may not end the run of `agent`, `""`: it may; the tasks that run is `on`, and those in its queue. */
async function againstStop(me: Agent, agent: Agent, root: Root) {
	const refused = (words: string) => ({ why: words, on: [], queued: [] });
	if (agent.id === me.id) {
		return refused("That is you: you stop when you end your turn");
	}
	const { main, helpers, personWaits, unread, matters } = await workOf(agent.id, root);
	if (main === undefined) {
		return refused(helpers.length === 0 ? "It isn't at work" : `Only a subagent of it is at work. ${ELSE}`);
	}
	const on = await matters([main]);
	const why = personWaits ? FOR_PERSON : againstEnding(on);
	if (why !== "") {
		return refused(why);
	}
	if (agent.spawner !== me.id && !(await isGivenBy(me, on, root))) {
		return refused(NOT_YOURS);
	}
	const open = (await openTasks(root)).filter(({ to }) => to === agent.id);
	return {
		why: "",
		on: open.filter(({ id }) => on.has(id)),
		queued: open.filter(({ id }) => unread.some((text) => text.startsWith(markOf(id)))),
	};
}

/** Whether operator `me` gave a task among `matters`, and nobody else one that is open still. */
async function isGivenBy(me: Agent, matters: ReadonlySet<string>, root: Root): Promise<boolean> {
	const store = await root.get(KurowireStore, {});
	const rows = await Promise.all([...matters].map((id) => store.task({ id }, root)));
	const tasks = rows.flatMap((row) => (row === null ? [] : [row.task]));
	return (
		tasks.some(({ from }) => from === me.id) && tasks.every(({ from, state }) => from === me.id || state !== "open")
	);
}

/**
 * Refuses to put `agents` away while one of them has work under way that `actor` may not end: its own, a subagent's, or
 * what it passed on and waits for. Those that do nothing may always go.
 */
export async function checkEnds({ operator }: Actor, agents: readonly Agent[], root: Root): Promise<void> {
	if (operator === null) {
		return;
	}
	const live = await liveTasks(root);
	const looked = await Promise.all(
		agents.map(async ({ name, ...agent }) => ({ name, why: await againstPuttingAway(operator, agent, live, root) })),
	);
	const left = looked.filter(({ why }) => why !== "");
	if (left.length > 0) {
		const each = left.map(({ name, why }) => `${name}: ${why}`).join(". ");
		throw forbidden(
			`kurowire: nothing was done, as this would end work that isn't yours to end. ${each}. Once that work is done, you can`,
		);
	}
}

async function againstPuttingAway(
	me: Agent,
	{ id, spawner }: Pick<Agent, "id" | "spawner">,
	live: readonly Task[],
	root: Root,
): Promise<string> {
	// One whose answer is on its way back isn't through with it either.
	const passedOn = live.filter(({ from }) => from === id);
	const { main, helpers, personWaits, matters } = await workOf(id, root);
	const going = [...(main === undefined ? [] : [main]), ...helpers];
	if (going.length === 0 && passedOn.length === 0) {
		return "";
	}
	const on = await matters(
		going,
		passedOn.map(({ at }) => at),
	);
	const why = personWaits ? FOR_PERSON : againstEnding(on);
	if (why !== "" || spawner === me.id) {
		return why;
	}
	// All it was given and hasn't answered goes with it, what waits in its queue too.
	const others = live.some(({ from, to, state }) => to === id && from !== me.id && state === "open");
	return !others && (await isGivenBy(me, on, root)) ? "" : NOT_YOURS;
}
