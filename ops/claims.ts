// Who waits for an agent's work. A task leads to who gave it, and on to what that one was on as it did: a person's words,
// another agent's task, and so on up. Whoever stands at the end waits for all of it.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { PERSON, UNKNOWN } from "../board/matters.ts";
import { agentOf, type Board } from "../board.ts";
import type { Root } from "../root.ts";
import type { Agent } from "../shapes.ts";
import { KurowireStore } from "../store.ts";
import { sure } from "../sure.ts";
import { type Work, workOf } from "./whose.ts";

/** Operator `me`, as whoever waits; and nobody, where who gave a task is gone from the grid or from Pi. */
const ME = "me";
const NOBODY = "nobody";

/** Follows tasks up for operator `me`: each agent on the way is looked at once. */
export class Claims {
	readonly me: Agent;
	readonly #board: Pick<Board, "agents">;
	readonly #root: Root;
	readonly #works = new Map<SessionId, Promise<Work | undefined>>();

	constructor(me: Agent, board: Pick<Board, "agents">, root: Root) {
		this.me = me;
		this.#board = board;
		this.#root = root;
	}

	/** What agent `id` does; `undefined`: nothing, as nobody can ask it. */
	workOf(id: SessionId): Promise<Work | undefined> {
		const work = this.#works.get(id) ?? workOf(id, this.#root);
		this.#works.set(id, work);
		return work;
	}

	/** Who waits for work that began with `matters`: `PERSON`, `UNKNOWN`, `ME`, `NOBODY`, other agents by their ids. */
	async waiting(matters: Iterable<string>): Promise<ReadonlySet<string>> {
		const found = new Set<string>();
		const seen = new Set<string>();
		let next = [...matters];
		while (next.length > 0) {
			// biome-ignore lint/performance/noAwaitInLoops: each step up is known from the one before it.
			const above = await Promise.all(next.map((matter) => this.#above(matter)));
			for (const { who } of above) {
				for (const one of who) {
					found.add(one);
				}
			}
			for (const matter of next) {
				seen.add(matter);
			}
			next = above.flatMap(({ given }) => given).filter((matter) => !seen.has(matter));
		}
		return found;
	}

	/** Who waits for `matter`, and the tasks its giver was on as it gave that: whoever gave these waits for it too. */
	async #above(matter: string): Promise<{ readonly who: readonly string[]; readonly given: readonly string[] }> {
		const ends = (who: string) => ({ who: [who], given: [] });
		if (matter === PERSON || matter === UNKNOWN) {
			return ends(matter);
		}
		const row = await (await this.#root.get(KurowireStore, {})).task({ id: matter }, this.#root);
		if (row === null) {
			return ends(UNKNOWN);
		}
		const { from, at } = row.task;
		if (from === this.me.id) {
			return ends(ME);
		}
		const giver = agentOf(this.#board, from);
		const work = giver === undefined ? undefined : await this.workOf(from);
		if (work === undefined) {
			return ends(NOBODY);
		}
		const on = await work.matters([], [at]);
		const given = [...on].filter((one) => one !== PERSON && one !== UNKNOWN);
		if (on.size > 0) {
			// What a person asked its giver for is between the two of them: the giver waits, and is told.
			return { who: given.length < on.size ? [from] : [], given };
		}
		// It gave the task of its own accord, or on a message.
		return ends(this.#isCrew(sure(giver)) ? ME : from);
	}

	/** Whether the operator spawned `agent`, or one it spawned did, and so on. */
	#isCrew(agent: Agent): boolean {
		const seen = new Set<string>();
		for (let one: Agent | undefined = agent; one !== undefined && !seen.has(one.id); ) {
			if (one.spawner === this.me.id) {
				return true;
			}
			seen.add(one.id);
			one = agentOf(this.#board, one.spawner ?? "");
		}
		return false;
	}

	/** Whether nobody waits for it but the operator: `who` as `waiting` answers. Work nobody gave it isn't its own. */
	static isMine(who: ReadonlySet<string>): boolean {
		return who.size > 0 && [...who].every((one) => one === ME || one === NOBODY);
	}
}
