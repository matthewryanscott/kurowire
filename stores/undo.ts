// What can be taken back, each step by itself: by the message that says it was done, or the last one by the keys.

import type { Question } from "../kurowire.ts";
import { Signal } from "./signal.ts";

export interface Step {
	readonly label: string;
	/** What it changes: cards by their ids, uplinks by their ends (`pairOf`). */
	readonly on: () => readonly string[];
	/** What else has to be there still for it to be taken back. */
	readonly needs?: readonly string[];
	/**
	 * `false`: refused, which was said; `undefined`: put off until the person answered; a text: what is to be said of it,
	 * where not all of it could be taken back.
	 */
	readonly undo: () => Promise<unknown>;
	readonly redo: () => Promise<unknown>;
	/** What is asked before it is taken back, or done again: `undefined` while nothing under way is touched by it. */
	readonly asks?: { readonly undo?: Ask; readonly redo?: Ask };
}
/** Of agents off the grid the page has to find out first. */
type Ask = () => Question | undefined | Promise<Question | undefined>;

interface Done {
	readonly step: Step;
	readonly doing: Promise<boolean>;
	/** Whether it was refused as it was taken back. */
	readonly refused?: boolean;
}
interface Undone {
	readonly step: Step;
	readonly undoing: Promise<unknown>;
}

/** The uplink between `a` and `b`, whichever way round, as a step is on it. */
export const pairOf = (a: string, b: string): string =>
	[a, b].toSorted((one, other) => (one < other ? -1 : 1)).join(" ");

/** How many steps back one can go. */
const STEPS = 100;

/** What the person did last on the grid, to take back and do again. */
export class UndoStack extends Signal {
	#done: readonly Done[] = [];
	#undone: readonly Undone[] = [];

	/**
	 * Does `step`, there to take back at once: an undo pressed before the grid has it waits for it. One that is refused
	 * is no step.
	 */
	async do(step: Step, run: () => Promise<boolean> = async () => Boolean(await step.redo())): Promise<boolean> {
		const doing = run();
		const kept = { step, doing };
		this.#set([...this.#done.slice(1 - STEPS), kept], []);
		const done = await doing;
		if (!done) {
			this.#set(this.#done.filter((each) => each !== kept));
		}
		return done;
	}

	/** Whether `step` can be taken back by itself: nothing it changed, or needs, was changed again since. */
	canUndo(step: Step): boolean {
		const at = this.#done.findLastIndex((each) => each.step === step);
		const on = new Set([...step.on(), ...(step.needs ?? [])]);
		return at >= 0 && !this.#done.slice(at + 1).some((later) => later.step.on().some((id) => on.has(id)));
	}

	/** What the next undo takes back, and the next redo does again. */
	next(way: "undo" | "redo"): Step | undefined {
		return (way === "undo" ? this.#done : this.#undone).at(-1)?.step;
	}

	/**
	 * Takes `step` back, and answers what is to be said of it; `undefined`: it wasn't. Refused, it is there to try once more,
	 * and refused again it is let go: it would stand before all that was done earlier.
	 */
	async undo(step: Step): Promise<string | undefined> {
		const kept = this.#done.findLast((each) => each.step === step);
		if (kept === undefined) {
			return undefined;
		}
		const at = this.#done.indexOf(kept);
		this.#set(this.#done.filter((each) => each !== kept));
		if (!(await kept.doing)) {
			return undefined;
		}
		// There to do again at once, too.
		const undone = { step, undoing: Promise.resolve(step.undo()) };
		this.#set(this.#done, [...this.#undone, undone]);
		const done = await undone.undoing;
		if (done !== false && done !== undefined) {
			return typeof done === "string" ? done : `Undone: ${step.label}`;
		}
		const back = done === undefined ? [kept] : [{ ...kept, refused: true }];
		this.#set(
			this.#done.toSpliced(at, 0, ...(done === false && kept.refused === true ? [] : back)),
			this.#undone.filter((each) => each !== undone),
		);
		return undefined;
	}

	/** Does `step` again, once taken back; as with `undo`. */
	async redo(step: Step): Promise<string | undefined> {
		const kept = this.#undone.findLast((each) => each.step === step);
		if (kept === undefined) {
			return undefined;
		}
		this.#set(
			this.#done,
			this.#undone.filter((each) => each !== kept),
		);
		await kept.undoing;
		const again = { step, doing: Promise.resolve(step.redo()).then((done) => done !== false && done !== undefined) };
		this.#set([...this.#done, again]);
		if (await again.doing) {
			return `Done again: ${step.label}`;
		}
		this.#set(
			this.#done.filter((each) => each !== again),
			[...this.#undone, kept],
		);
		return undefined;
	}

	#set(done: readonly Done[], undone = this.#undone): void {
		this.#done = done;
		this.#undone = undone;
		this.tell();
	}
}
