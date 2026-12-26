// Whose work an operator may end, by a stop or by putting an agent away: that of an agent it spawned, and whatever nobody
// but it waits for (`claims.ts`), however far it was passed on; never what a person waits for, or what nobody can tell the
// beginning of. A person may end any.

import { forbidden } from "@earendil-works/pi-roam/v1";
import { markOf } from "../board/answers.ts";
import { PERSON, STOPPED, UNKNOWN } from "../board/matters.ts";
import { agentOf, type Board } from "../board.ts";
import { Queue } from "../contract.ts";
import { callOff, ended as over } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import type { Agent, Task } from "../shapes.ts";
import { KurowireStore, liveTasks } from "../store.ts";
import { stop } from "./agents.ts";
import { Claims } from "./claims.ts";
import type { Actor, Site } from "./site.ts";

const ELSE = "You can message it, or tell the person";
const FOR_PERSON = `A person waits for what it is on, or wrote to it since. ${ELSE}`;
const NOBODY_KNOWS = `It can't be told what its work began with, so it may be a person's. ${ELSE}`;
const NOT_YOURS = `You didn't spawn it, and what it is on isn't for you alone. ${ELSE}`;
const NOT_AT_WORK = "It isn't at work";

/** Why the operator may not end work of `agent` that began with `matters`; `""`: it may. */
async function against(claims: Claims, agent: Agent, matters: Iterable<string>): Promise<string> {
	const who = await claims.waiting(matters);
	if (who.has(PERSON)) {
		return FOR_PERSON;
	}
	if (who.has(UNKNOWN)) {
		return NOBODY_KNOWS;
	}
	return agent.spawner === claims.me.id || Claims.isMine(who) ? "" : NOT_YOURS;
}

/** What came of an operator's stop of one agent: the tasks that ended with it, and those it takes up next. */
interface Stop {
	readonly why: string;
	readonly on: readonly Task[];
	readonly queued: readonly Task[];
}
const left = (why: string): Stop => ({ why, on: [], queued: [] });

/**
 * Ends the runs of `agents`, as far as `actor` may: who was stopped, whom it left and why, and the tasks that waited for
 * those stopped, which they take up next. A person's stop is Pi's own: it takes along what waits.
 */
export async function stopAll({ grid, root }: Site, { operator }: Actor, board: Board, agents: readonly Agent[]) {
	if (operator === null) {
		const ended = await Promise.all(agents.map(({ id }) => stop(id, root).catch(() => false)));
		return { stopped: agents.filter((_agent, at) => ended[at]).map(({ name }) => name), left: [], next: [] };
	}
	const claims = new Claims(operator, board, root);
	const live = await liveTasks(root);
	const all = await Promise.all(
		agents.map(async (agent) => ({ agent, ...(await stopOne(claims, agent, live, root)) })),
	);
	const stopped = all.filter(({ why }) => why === "");
	const tasks = stopped.flatMap(({ on }) =>
		on.map((task) => over(task, "cancelled", "The agent was stopped while it worked on it.")),
	);
	await (await root.get(KurowireStore, {})).putTasks({ grid, tasks, delivered: false }, root);
	return {
		stopped: stopped.map(({ agent }) => agent.name),
		left: all.flatMap(({ agent, why }) => (why === "" ? [] : [{ name: agent.name, why }])),
		next: stopped.flatMap(({ agent, queued }) =>
			queued.map(({ title, from }) => ({
				name: agent.name,
				task: title,
				from: agentOf(board, from)?.name ?? "an agent no longer here",
			})),
		),
	};
}

/** Ends the run of `agent`, if the operator may: that very run, and nothing that waits behind it. */
async function stopOne(claims: Claims, agent: Agent, live: readonly Task[], root: Root): Promise<Stop> {
	const { me } = claims;
	if (agent.id === me.id) {
		return left("That is you: you stop when you end your turn");
	}
	const work = await claims.workOf(agent.id);
	if (work?.main === undefined) {
		return left(
			work === undefined || work.helpers.length === 0 ? NOT_AT_WORK : `Only a subagent of it is at work. ${ELSE}`,
		);
	}
	const on = await work.matters([work.main]);
	const open = live.filter(({ to, state }) => to === agent.id && state === "open");
	const why = work.personWaits ? FOR_PERSON : await against(claims, agent, stillWaitedFor(on, open));
	if (why !== "") {
		return left(why);
	}
	const { first } = work.main;
	const note = `${STOPPED} ${me.name} stopped you at this, and nobody waits for it any more. What you changed so far stays. What comes next is something else.`;
	const queue = await root.get(Queue, { session: agent.id });
	if (!(await queue.stop({ ...(first === undefined ? {} : { first }), note }, root))) {
		return left(`${NOT_AT_WORK} on that any more`);
	}
	return {
		why: "",
		on: open.filter(({ id }) => on.has(id)),
		queued: open.filter(({ id }) => work.unread.some((text) => text.startsWith(markOf(id)))),
	};
}

/** Of `matters`, without the tasks that are over, where some are `open` still. */
function stillWaitedFor(matters: ReadonlySet<string>, open: readonly Task[]): readonly string[] {
	const isOpen = (matter: string) => matter === PERSON || matter === UNKNOWN || open.some(({ id }) => id === matter);
	const those = [...matters].filter(isOpen);
	return those.length === 0 ? [...matters] : those;
}

/**
 * Refuses to put `agents` away while one of them has work under way that `actor` may not end: its own, a subagent's, or
 * what it passed on and waits for. Those that do nothing may always go.
 */
export async function checkEnds(
	{ operator }: Actor,
	board: Board,
	agents: readonly Agent[],
	root: Root,
): Promise<void> {
	if (operator === null) {
		return;
	}
	const claims = new Claims(operator, board, root);
	const live = await liveTasks(root);
	const looked = await Promise.all(
		agents.map(async (agent) => ({
			name: agent.name,
			why: await againstPuttingAway(claims, agent, live),
		})),
	);
	const kept = looked.filter(({ why }) => why !== "");
	if (kept.length > 0) {
		const each = kept.map(({ name, why }) => `${name}: ${why}`).join(". ");
		throw forbidden(
			`kurowire: nothing was done, as this would end work that isn't yours to end. ${each}. Once that work is done you can, and the person can at any time`,
		);
	}
}

async function againstPuttingAway(claims: Claims, agent: Agent, live: readonly Task[]): Promise<string> {
	const work = await claims.workOf(agent.id);
	if (work === undefined) {
		return "";
	}
	// One whose answer is on its way back isn't through with it either.
	const passedOn = live.filter(({ from }) => from === agent.id);
	const going = [...(work.main === undefined ? [] : [work.main]), ...work.helpers];
	if (going.length === 0 && passedOn.length === 0) {
		return "";
	}
	const on = await work.matters(
		going,
		passedOn.map(({ at }) => at),
	);
	// All it was given and hasn't answered goes with it, what waits in its queue too.
	const open = live.filter(({ to, state }) => to === agent.id && state === "open");
	return work.personWaits
		? FOR_PERSON
		: against(claims, agent, [...stillWaitedFor(on, open), ...open.map(({ id }) => id)]);
}

/** Takes back what agents `gone`, put away by an operator, had given to others: whoever is at work on it is told. */
export async function callOffGiven({ grid, root }: Site, gone: readonly string[]): Promise<void> {
	const given = (await liveTasks(root)).filter(
		({ from, to, state }) => state === "open" && gone.includes(from) && !gone.includes(to),
	);
	const store = await root.get(KurowireStore, {});
	await inTurn(given, async (task) => {
		const off = over(task, "cancelled", "Who gave it was dismissed.");
		await store.putTasks({ grid, tasks: [off], delivered: false }, root);
		// One in Pi's archive can't be told, and does nothing.
		await callOff(off, root).catch(() => undefined);
	});
}
