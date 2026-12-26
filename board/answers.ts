// What a task came to, read from how Pi says its words stand with who has it, and whom an agent waits for.

import type { Task } from "../shapes.ts";

/** Which open tasks `session` gave. */
export const waitsOn = <T extends Pick<Task, "from">>(open: readonly T[], session: string): readonly T[] =>
	open.filter((task) => task.from === session);

/** What marks a task's input in a transcript. */
export const markOf = (id: string) => `[Task ${id}]`;

/** How something said to an agent stands with it. */
export type Stand =
	/** Not read yet, or read in the run that goes on. */
	| { readonly kind: "waits" }
	/** Still in its queue though it does nothing: its last run failed or was stopped, for `reason`. */
	| { readonly kind: "left"; readonly reason: string }
	/** Its run ended without an answer, or a stop took it out of the queue before it was read. */
	| { readonly kind: "ended"; readonly reason: string; readonly read: boolean }
	/** The run that read it, at `at`, ended with `words`, its entry `entry`. `next`: when it read something after that. */
	| {
			readonly kind: "answered";
			readonly at: number;
			readonly words: string;
			readonly entry: number;
			readonly next: number | null;
	  };

/** What a task came to so far: as its input stands, or as what its helpers' answers led to does. */
export type Came = Stand | { readonly kind: "unplaced" };

const WAITS: Stand = { kind: "waits" };
/** An answer the taker waits for that isn't there yet. */
const AWAY: Stand = { kind: "waits" };

/**
 * How all stands that belongs to a task whose own input stands as `own`: that, and the answers of the tasks its taker gave
 * on for it (`given`; `back`: how the answer of one stands). For it are those given in the run that read it, and in the
 * runs that read their answers. What the taker does in other runs, for others, is no part of it.
 */
function partsOf<G extends { readonly at: number }>(
	own: Stand,
	given: readonly G[],
	back: (part: G) => Stand | undefined,
): Stand[] {
	const parts = new Set<G>();
	const all = [own];
	// It grows while it is read.
	for (const run of all) {
		if (run.kind === "answered") {
			const { at, next } = run;
			for (const part of given.filter(
				(one) => !parts.has(one) && one.at >= at && (next === null || one.at < next),
			)) {
				parts.add(part);
				all.push(back(part) ?? AWAY);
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
	return answers.length < all.length ? WAITS : answers.reduce((last, one) => (one.entry > last.entry ? one : last));
}

/**
 * Whether a person's stop of its taker ends a task: it does what is read now, and what waits to be read. One that only
 * waits for a helper goes on once that is back.
 */
export function endsWithStop<G extends { readonly at: number }>(
	own: Stand | undefined,
	given: readonly G[],
	back: (part: G) => Stand | undefined,
): boolean {
	const all = own?.kind === "answered" ? partsOf(own, given, back) : [];
	return !all.includes(AWAY) || all.some((one) => one !== AWAY && (one.kind === "waits" || one.kind === "left"));
}
