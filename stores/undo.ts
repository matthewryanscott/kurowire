// What can be taken back, each step by itself: by the message that says it was done, or the last one by the keys.

import type { Question } from "../kurowire.ts";
import { Signal } from "./signal.ts";

export interface Step {
	readonly label: string;
	/** What it changes: cards by their ids, uplinks by their ends (`pairOf`). */
	readonly on: () => readonly string[];
	/** What else has to be there still for it to be taken back. */
	readonly needs?: readonly string[];
	/** `false`: refused, which was said; `null`: it asks first; a text: for what it wasn't done, and why. */
	readonly undo: () => Promise<unknown>;
	readonly redo: () => Promise<unknown>;
	/** What is asked before it is taken back, or done again: `undefined` while nothing under way is touched by it. */
	readonly asks?: { readonly undo?: Ask; readonly redo?: Ask };
	/** Whether nothing would come of that any more: it is passed over then. */
	readonly isOver?: (way: Way) => boolean;
}
type Way = "undo" | "redo";
/** Of agents off the grid the page has to find out first. */
type Ask = () => Question | undefined | Promise<Question | undefined>;

interface Done {
	readonly step: Step;
	readonly doing: Promise<boolean>;
	/** Whether it was to be taken back once, and refused. */
	readonly refused?: true;
}
interface Undone {
	readonly step: Step;
	readonly undoing: Promise<unknown>;
}

/** The uplink between `a` and `b`, whichever way round, as a step is on it. */
export const pairOf = (a: string, b: string): string =>
	[a, b].toSorted((one, other) => (one < other ? -1 : 1)).join(" ");

const isDone = (done: unknown): boolean => done !== false && done !== null;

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
		return (
			at >= 0 &&
			step.isOver?.("undo") !== true &&
			!this.#done.slice(at + 1).some((later) => later.step.on().some((id) => on.has(id)))
		);
	}

	/** What the next undo takes back, and the next redo does again. */
	next(way: Way): Step | undefined {
		return (way === "undo" ? this.#done : this.#undone).findLast(({ step }) => step.isOver?.(way) !== true)?.step;
	}

	/**
	 * Takes `step` back; a text: what it wasn't taken back for. `false`: it is no step any more, or was refused. Then it
	 * is there to try once more, and refused again it is let go: it would stand before all that was done earlier.
	 */
	async undo(step: Step): Promise<boolean | string> {
		const kept = this.#done.findLast((each) => each.step === step);
		if (kept === undefined) {
			return false;
		}
		const at = this.#done.indexOf(kept);
		this.#set(this.#done.filter((each) => each !== kept));
		if (!(await kept.doing)) {
			return false;
		}
		// There to do again at once, too.
		const undone = { step, undoing: Promise.resolve(step.undo()) };
		this.#set(this.#done, [...this.#undone, undone]);
		const done = await undone.undoing;
		if (isDone(done)) {
			return typeof done === "string" ? done : true;
		}
		const back = done === false ? { ...kept, refused: true as const } : kept;
		this.#set(
			done === false && kept.refused === true ? this.#done : this.#done.toSpliced(at, 0, back),
			this.#undone.filter((each) => each !== undone),
		);
		return false;
	}

	/** Does `step` again, once taken back; as with `undo`. */
	async redo(step: Step): Promise<boolean | string> {
		const kept = this.#undone.findLast((each) => each.step === step);
		if (kept === undefined) {
			return false;
		}
		this.#set(
			this.#done,
			this.#undone.filter((each) => each !== kept),
		);
		await kept.undoing;
		const doing = Promise.resolve(step.redo());
		const again = { step, doing: doing.then(isDone) };
		this.#set([...this.#done, again]);
		const done = await doing;
		if (isDone(done)) {
			return typeof done === "string" ? done : true;
		}
		this.#set(
			this.#done.filter((each) => each !== again),
			[...this.#undone, kept],
		);
		return false;
	}

	#set(done: readonly Done[], undone = this.#undone): void {
		this.#done = done;
		this.#undone = undone;
		this.tell();
	}
}
