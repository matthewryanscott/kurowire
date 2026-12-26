// What a person does to the grid and can take back. Each goes to the server at once, and says so where it isn't plain to
// see. One that would end something under way, which no undo brings back, asks first. What it needs of the grid it reads as
// it runs.

import type { Placed } from "../geometry.ts";
import type { Question } from "../kurowire.ts";
import type { NoteScope } from "../shapes.ts";
import type { Step } from "../stores/undo.ts";
import { run, type Scene } from "./scene.ts";

export type Steps = ReturnType<typeof stepsOf>;

export function stepsOf(scene: Scene) {
	const { boxes, history, now, say, setDialog } = scene;
	const call = (doIt: Parameters<typeof run>[1]) => run(scene, doIt);
	/** Does `doIt`, and keeps it to take back. */
	const step = (label: string, doIt: () => Promise<boolean>, back: () => Promise<unknown>, asks: Step["asks"] = {}) =>
		history.do({ label, undo: back, redo: doIt, asks });
	/** Does `then`, once the person said yes to `question`, where there is one. */
	const whenSure = (question: Question | undefined, then: () => Promise<void>): void => {
		if (question === undefined) {
			void then();
		} else {
			setDialog({ ...question, yes: () => void then() });
		}
	};

	const undo = async (): Promise<void> =>
		whenSure(await history.asks("undo"), async () => {
			const label = await history.undo();
			// Refused, it said why.
			if (label !== "") {
				say(label === undefined ? "Nothing to undo" : `Undone: ${label}`);
			}
		});
	const redo = async (): Promise<void> =>
		whenSure(await history.asks("redo"), async () => {
			const label = await history.redo();
			say(label === undefined ? "Nothing to redo" : `Done again: ${label}`);
		});
	const undoable = { undo: () => void undo() };

	/** Puts cards where they were dragged, for good; shown there meanwhile. */
	const place = async (
		to: readonly Placed[],
		from: readonly Placed[],
		label: "Move" | "Resize" | "Tidy up",
	): Promise<void> => {
		// Its size goes along only where that is what changed: a collapsed card keeps the one it opens at.
		const put = (all: readonly Placed[]) =>
			call((edit, ctx) =>
				edit.place(
					{ boxes: all.map(({ id, x, y, w, h }) => (label === "Resize" ? { id, x, y, w, h } : { id, x, y })) },
					ctx,
				),
			);
		boxes.drag(to);
		await step(
			label,
			() => put(to),
			() => put(from),
		);
		boxes.drop(to.map(({ id }) => id));
	};

	const link = (a: string, b: string) =>
		step(
			"Uplink",
			() => call((edit, ctx) => edit.link({ a, b }, ctx)),
			() => call((edit, ctx) => edit.unlink({ a, b }, ctx)),
		);
	const unlink = async (a: string, b: string): Promise<void> => {
		const done = await step(
			"Cut uplink",
			() => call((edit, ctx) => edit.unlink({ a, b }, ctx)),
			() => call((edit, ctx) => edit.link({ a, b }, ctx)),
		);
		if (done) {
			say("Uplink cut", undoable);
		}
	};
	/** Uplinks all of `ids` with each other. */
	const linkAll = (ids: readonly string[]): void => {
		for (const [index, a] of ids.entries()) {
			for (const b of ids.slice(index + 1)) {
				void link(a, b);
			}
		}
	};

	/**
	 * Says who sees note `id`. Unless the person said yes to it (`isSure`), it asks first where every project's agents would see it, or
	 * other projects' grids lose it.
	 */
	const setScope = async (id: string, to: NoteScope, isSure = false): Promise<void> => {
		const pin = now().data.pins.find((each) => each.id === id);
		if (pin === undefined || pin.scope === to) {
			return;
		}
		if (to === "global" && !isSure) {
			setDialog({ kind: "scope", id, scope: to, others: 0 });
			return;
		}
		const { scope: from, name } = pin;
		let others = 0;
		const put = async (next: NoteScope, gone: boolean) => {
			const done = await call(async (edit, ctx) => {
				({ others } = await edit.setScope({ id, scope: next, leave: gone }, ctx));
			});
			return done && others === 0;
		};
		const done = await step(
			"Change who sees it",
			() => put(to, isSure),
			// Taken back, it leaves the grids it was put on meanwhile.
			() => put(from, true),
		);
		if (others > 0) {
			setDialog({ kind: "scope", id, scope: to, others });
		} else if (done) {
			say(SEEN[to](name), undoable);
		}
	};

	return { undo, redo, undoable, call, step, whenSure, place, link, unlink, linkAll, setScope };
}

/** What is said of a note once others see it. */
const SEEN: Readonly<Record<NoteScope, (name: string) => string>> = {
	global: (name) => `Agents on every grid can read ${name} now`,
	grid: (name) => `Every agent on this grid sees ${name} now`,
	linked: (name) => `Only linked agents see ${name} now`,
};
