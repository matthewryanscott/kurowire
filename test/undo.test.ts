// What can be taken back by itself, and what the grid says for a moment while one reaches for it.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import { ToastStore } from "../stores/toasts.ts";
import { pairOf, type Step, UndoStack } from "../stores/undo.ts";
import "./proof.ts";

describe("a step", () => {
	const did: string[] = [];
	const step = (label: string, on: readonly string[], more: Partial<Step> = {}): Step => ({
		label,
		on: () => on,
		redo: async () => did.push(`do ${label}`) > 0,
		undo: async () => did.push(`undo ${label}`) > 0,
		...more,
	});
	beforeEach(() => did.splice(0));

	it("is taken back by itself, whatever was done to others since, and done again", async () => {
		const history = new UndoStack();
		const [ann, bob] = [step("Ann", ["ann"]), step("Bob", ["bob"])];
		await history.do(ann);
		await history.do(bob);
		assert.ok(history.canUndo(ann));
		assert.equal(await history.undo(ann), "Undone: Ann");
		assert.deepEqual(did, ["do Ann", "do Bob", "undo Ann"]);
		assert.equal(history.canUndo(ann), false);
		assert.equal(history.next("undo"), bob);
		assert.equal(history.next("redo"), ann);
		assert.equal(await history.redo(ann), "Done again: Ann");
		assert.ok(history.canUndo(ann));
	});
	it("isn't, once something was done to what it is on or needs, until that is taken back", async () => {
		const history = new UndoStack();
		const cut = step("Cut", [pairOf("bob", "ann")], { needs: ["ann", "bob"] });
		const [other, gone] = [
			step("Cut another", [pairOf("ann", "cy")], { needs: ["ann", "cy"] }),
			step("Bob", ["bob"]),
		];
		await history.do(cut);
		await history.do(other);
		assert.ok(history.canUndo(cut), "another uplink of the same agent is another matter");
		await history.do(gone);
		assert.equal(history.canUndo(cut), false);
		await history.undo(gone);
		assert.ok(history.canUndo(cut));
	});
	it("that is refused as it is undone or done again stays where it was", async () => {
		const history = new UndoStack();
		let answer: boolean | undefined;
		const no = step("No", ["ann"], { undo: async () => answer });
		await history.do(no);
		// Put off, as often as it is, it stays; refused twice it doesn't.
		for (const [put, left] of [
			[undefined, no],
			[undefined, no],
			[false, no],
			[false, undefined],
		] as const) {
			answer = put;
			assert.equal(await history.undo(no), undefined);
			assert.equal(history.next("undo"), left);
			assert.equal(history.next("redo"), undefined);
		}
		let again = true;
		const once = step("Once", ["bob"], { redo: async () => again });
		await history.do(once);
		await history.undo(once);
		again = false;
		assert.equal(await history.redo(once), undefined);
		assert.equal(history.next("redo"), once);
		assert.equal(history.next("undo"), undefined);
	});
});

describe("a message", () => {
	const texts = (store: ToastStore) => store.toasts.map(({ text, gone }) => (gone === true ? "" : text));
	beforeEach(() => mock.timers.enable({ apis: ["setTimeout"] }));
	afterEach(() => mock.timers.reset());

	it("stays where it came while others above it go, and is gone with all of them", () => {
		const store = new ToastStore();
		store.say("Short");
		store.say("Long", { undo: () => undefined });
		mock.timers.tick(4000);
		assert.deepEqual(texts(store), ["", "Long"]);
		store.say("Next");
		assert.deepEqual(texts(store), ["Next", "Long"]);
		mock.timers.tick(9000);
		assert.deepEqual(texts(store), []);
	});
	it("isn't over while it is pointed at, and nothing takes its place once it was pressed", () => {
		const store = new ToastStore();
		store.say("Pointed at", { undo: () => undefined });
		const id = store.toasts[0]?.id ?? 0;
		store.hold(id);
		mock.timers.tick(20_000);
		assert.deepEqual(texts(store), ["Pointed at"]);
		for (const text of ["A", "B", "C"]) {
			store.say(text);
		}
		assert.deepEqual(texts(store), ["Pointed at", "", "B", "C"]);
		store.close(id);
		mock.timers.tick(20_000);
		store.say("D");
		assert.deepEqual(texts(store), ["", "D"]);
		store.hold(undefined);
		assert.deepEqual(texts(store), ["", "D"]);
	});
	it("gives its room to the next one where there are many", () => {
		const store = new ToastStore();
		for (const text of ["A", "B", "C", "D", "E"]) {
			store.say(text);
		}
		assert.deepEqual(texts(store), ["D", "E", "C"]);
	});
});
