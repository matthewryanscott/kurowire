// Whose run an operator may end, by a stop or by putting an agent away while it works: that of an agent it spawned, or one
// that is on a task it gave, and never one a person is talking with. A person may end any.

import { forbidden } from "@earendil-works/pi-roam/v1";
import { markOf } from "../board/answers.ts";
import type { Root } from "../root.ts";
import type { Agent, Task } from "../shapes.ts";
import { openTasks } from "../store.ts";
import { runNow, workOf } from "../transcript.ts";
import type { Actor } from "./site.ts";

const IDLE = "It isn't at work";

/** An agent whose run goes on, and why. */
interface Left {
	readonly name: string;
	readonly why: string;
}

/** Of `agents`, those whose run `actor` may end, and those it leaves. */
export async function endable(
	{ operator }: Actor,
	agents: readonly Agent[],
	root: Root,
): Promise<{ readonly ready: readonly Agent[]; readonly left: readonly Left[] }> {
	if (operator === null) {
		return { ready: agents, left: [] };
	}
	const given = (await openTasks(root)).filter((task) => task.from === operator.id);
	const looked = await Promise.all(
		agents.map(async (agent) => ({ agent, why: await against(operator, agent, given, root) })),
	);
	return {
		ready: looked.flatMap(({ agent, why }) => (why === "" ? [agent] : [])),
		left: looked.flatMap(({ agent, why }) => (why === "" ? [] : [{ name: agent.name, why }])),
	};
}

/** Why operator `me`, who has the open tasks `given` out, may not end the run of `agent`; `""`: it may. */
async function against(me: Agent, agent: Agent, given: readonly Task[], root: Root): Promise<string> {
	if (agent.id === me.id) {
		return "That is you: you stop when you end your turn";
	}
	const work = await workOf(agent.id, root);
	if (work === undefined) {
		return IDLE;
	}
	if (work.withPerson) {
		return "A person is talking with it: this run began with their message, or they wrote in it since. You can message it, or tell the person";
	}
	// One that is still in its queue isn't what it works on.
	const isOnIt = ({ id, to }: Task) => to === agent.id && !work.unread.some((text) => text.includes(markOf(id)));
	return agent.spawner === me.id || given.some(isOnIt)
		? ""
		: "You didn't spawn it, and it isn't on a task you gave. You can message it, or tell the person";
}

/** Refuses to put `agents` away while one is at work whose run `actor` may not end. Those that do nothing may always go. */
export async function checkEnds(actor: Actor, agents: readonly Agent[], root: Root): Promise<void> {
	if (actor.operator === null) {
		return;
	}
	const runs = await Promise.all(agents.map(({ id }) => runNow(id, root)));
	const working = agents.filter((_agent, at) => runs[at]?.state === "working");
	const { left } = await endable(actor, working, root);
	// It may have ended its run since.
	const still = left.filter(({ why }) => why !== IDLE);
	if (still.length > 0) {
		throw forbidden(
			`kurowire: nothing was done, as this would end work that isn't yours to end. ${still.map(({ name, why }) => `${name}: ${why}`).join(". ")}. Once they are done, you can`,
		);
	}
}
