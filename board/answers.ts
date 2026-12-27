// What a task came to, read from how Pi says its words stand with who has it, and whom an agent waits for.

import type { Task } from "../shapes.ts";

/** Which open tasks `session` gave. */
export const waitsOn = <T extends Pick<Task, "from">>(open: readonly T[], session: string): readonly T[] =>
	open.filter((task) => task.from === session);

/** From when to when what an agent gave on was for one thing it was told; `null`: it has read nothing else since. */
export interface Span {
	readonly from: number;
	readonly to: number | null;
}

/** How something said to an agent stands with it. */
export type Stand =
	/** Not read yet, or read in the run that goes on. */
	| { readonly kind: "waits" }
	/** Still in its queue though it does nothing: its last run failed or was stopped, for `reason`. */
	| { readonly kind: "left"; readonly reason: string }
	/** Its run ended without an answer, or a stop took it out of the queue before it was read. */
	| { readonly kind: "ended"; readonly reason: string; readonly read: boolean }
	/** It came to `words`, entry `entry`, which ended the last of the runs `spans`: the one that read it, and a subagent's reports. */
	| {
			readonly kind: "answered";
			readonly spans: Span[];
			readonly words: string;
			readonly entry: number;
	  };

/** What stands for the run that began with entry `first`, where something was said to an agent under no name. */
export const runMark = (first: number): string => `${RUN}${first}`;
export const runMarked = (request: string): number | undefined =>
	request.startsWith(RUN) ? Number(request.slice(RUN.length)) : undefined;
const RUN = "run:";

/**
 * What a task came to so far: as its input stands, or as what its helpers' answers led to does. `waits`: its taker isn't
 * through with something it was told. `out`: it is, but a helper's answer hasn't reached it.
 */
export type Came = Stand | { readonly kind: "unplaced" | "out" };

/**
 * How all stands that belongs to a task whose own input stands as `own`: that, and the answers of the tasks its taker gave
 * on for it (`given`; `back`: how the answer of one stands). For it are those given in the run that read it, and in the
 * runs that read their answers. What the taker does in other runs, for others, is no part of it.
 */
function partsOf<G extends { readonly at: number }>(
	own: Stand,
	given: readonly G[],
	back: (part: G) => Stand | undefined,
): Came[] {
	const parts = new Set<G>();
	const all: Came[] = [own];
	// It grows while it is read.
	for (const run of all) {
		if (run.kind === "answered") {
			const isIn = ({ at }: G) => run.spans.some(({ from, to }) => at >= from && (to === null || at < to));
			for (const part of given.filter((one) => !parts.has(one) && isIn(one))) {
				parts.add(part);
				all.push(back(part) ?? { kind: "out" });
			}
		}
	}
	return all;
}

/**
 * What a task came to (`partsOf` says by what): it is answered once every part of it was, by what is said then.
 *
 * It waits only for tasks given after it was read, so two agents that ask each other both come to an end.
 */
export function cameTo<G extends { readonly at: number }>(
	own: Stand | undefined,
	given: readonly G[],
	back: (part: G) => Stand | undefined,
): Came {
	if (own === undefined) {
		return { kind: "unplaced" };
	}
	const all = partsOf(own, given, back);
	const over = all.find((one) => one.kind === "ended" || one.kind === "left");
	if (over !== undefined) {
		return over === own ? own : { kind: "ended", reason: over.reason, read: true };
	}
	const answers = all.filter((one) => one.kind === "answered");
	return (
		all.find(({ kind }) => kind === "waits") ??
		all.find(({ kind }) => kind === "out") ??
		answers.reduce((last, one) => (one.entry > last.entry ? one : last))
	);
}
