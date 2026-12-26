// What can be taken back.

import type { Question } from "../kurowire.ts";

export interface Step {
	readonly label: string;
	/** `false`: refused, which was said; a text: what is to be said of it, where not all of it could be taken back. */
	readonly undo: () => Promise<unknown>;
	readonly redo: () => Promise<unknown>;
	/** What is asked before it is taken back, or done again: `undefined` while nothing under way is touched by it. */
	readonly asks?: { readonly undo?: Ask; readonly redo?: Ask };
}
/** Of agents off the grid the page has to find out first. */
type Ask = () => Question | undefined | Promise<Question | undefined>;

/** How many steps back one can go. */
const STEPS = 100;

/** What the person did last on the grid, to take back and do again. */
export class UndoStack {
	#done: (Step & { readonly doing: Promise<boolean>; readonly refused?: true })[] = [];
	#undone: (Step & { readonly undoing: Promise<unknown> })[] = [];

	/**
	 * Does `step`, there to take back at once: an undo pressed before the grid has it waits for it. One that is refused
	 * is no step.
	 */
	async do(step: Step, run: () => Promise<boolean> = async () => Boolean(await step.redo())): Promise<boolean> {
		const doing = run();
		const kept = { ...step, doing };
		this.#done = [...this.#done.slice(1 - STEPS), kept];
		this.#undone = [];
		const done = await doing;
		if (!done) {
			this.#done = this.#done.filter((each) => each !== kept);
		}
		return done;
	}

	/** What is asked before the next undo, or the next redo. */
	asks(way: "undo" | "redo"): ReturnType<Ask> {
		return (way === "undo" ? this.#done : this.#undone).at(-1)?.asks?.[way]?.();
	}

	/**
	 * Takes the last step back, and says so; `""`: it was refused. It is there to try once more then, and refused again
	 * it is let go: it would stand before all that was done earlier.
	 */
	async undo(): Promise<string | undefined> {
		const step = this.#done.pop();
		if (step === undefined) {
			return undefined;
		}
		if (!(await step.doing)) {
			return this.undo();
		}
		// There to do again at once, too.
		const undoing = Promise.resolve(step.undo());
		const undone = { ...step, undoing };
		this.#undone.push(undone);
		const done = await undoing;
		if (done === false) {
			this.#undone = this.#undone.filter((each) => each !== undone);
			if (step.refused === undefined) {
				this.#done.push({ ...step, refused: true });
			}
			return "";
		}
		return typeof done === "string" ? done : `Undone: ${step.label}`;
	}

	async redo(): Promise<string | undefined> {
		const step = this.#undone.pop();
		if (step === undefined) {
			return undefined;
		}
		await step.undoing;
		const doing = Promise.resolve(step.redo()).then(() => true);
		this.#done.push({ ...step, doing });
		await doing;
		return step.label;
	}
}
