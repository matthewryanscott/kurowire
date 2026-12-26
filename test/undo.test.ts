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
		assert.ok(await history.undo(ann));
		assert.deepEqual(did, ["do Ann", "do Bob", "undo Ann"]);
		assert.equal(history.canUndo(ann), false);
		assert.equal(history.next("undo"), bob);
		assert.equal(history.next("redo"), ann);
		assert.ok(await history.redo(ann));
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
	it("nothing would come of any more is passed over, both ways, and its message has no Undo", async () => {
		const history = new UndoStack();
		let over = false;
		const [ann, bob] = [step("Ann", ["ann"]), step("Bob", ["bob"], { isOver: () => over })];
		await history.do(ann);
		await history.do(bob);
		assert.ok(history.canUndo(bob));
		over = true;
		assert.equal(history.canUndo(bob), false);
		assert.equal(history.next("undo"), ann);
		over = false;
		await history.undo(bob);
		over = true;
		assert.equal(history.next("redo"), undefined);
	});
	it("that is refused twice is let go, and one that only asked first is not", async () => {
		const history = new UndoStack();
		const [first, asks, no] = [
			step("First", ["cy"]),
			step("Asks", ["bob"], { undo: async () => null }),
			step("No", ["ann"], { undo: async () => false }),
		];
		for (const one of [first, asks, no]) {
			await history.do(one);
		}
		assert.equal(await history.undo(no), false);
		assert.equal(history.next("undo"), no);
		assert.equal(await history.undo(no), false);
		assert.equal(history.next("undo"), asks);
		for (let time = 0; time < 3; time++) {
			assert.equal(await history.undo(asks), false);
			assert.equal(history.next("undo"), asks);
		}
		assert.equal(history.next("redo"), undefined);
	});
	it("that is refused as it is undone or done again stays where it was", async () => {
		const history = new UndoStack();
		const no = step("No", ["ann"], { undo: async () => false });
		await history.do(no);
		assert.equal(await history.undo(no), false);
		assert.equal(history.next("undo"), no);
		assert.equal(history.next("redo"), undefined);
		let again = true;
		const once = step("Once", ["bob"], { redo: async () => again });
		await history.do(once);
		await history.undo(once);
		again = false;
		assert.equal(await history.redo(once), false);
		assert.equal(history.next("redo"), once);
		assert.equal(history.next("undo"), no);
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
	it("stays until it is closed where what it says is nowhere else, however many come after it", () => {
		const store = new ToastStore();
		store.say("Kept at refs/x", { kept: true });
		for (const text of ["A", "B", "C", "D"]) {
			store.say(text);
		}
		assert.deepEqual(texts(store), ["Kept at refs/x", "D", "B", "C"]);
		mock.timers.tick(600_000);
		assert.deepEqual(texts(store), ["Kept at refs/x"]);
		store.close(store.toasts[0]?.id ?? 0);
		assert.deepEqual(texts(store), []);
	});
	it("about one thing takes the place of the one before it, and stays as long as it says", () => {
		const store = new ToastStore();
		store.say("To Ann", { about: "view", stays: 20_000 });
		store.say("Else");
		store.say("To Bob", { about: "view", stays: 20_000 });
		assert.deepEqual(texts(store), ["To Bob", "Else"]);
		mock.timers.tick(19_000);
		assert.deepEqual(texts(store), ["To Bob"]);
		mock.timers.tick(2000);
		assert.deepEqual(texts(store), []);
	});
	it("with something to press stays though many come after it that only say that something was done", () => {
		const store = new ToastStore();
		store.say("Ann removed", { undo: () => undefined });
		for (const text of ["A", "B", "C", "D"]) {
			store.say(text);
		}
		assert.deepEqual(texts(store), ["Ann removed", "C", "D"]);
		store.say("Bob removed", { undo: () => undefined });
		store.say("Cy removed", { undo: () => undefined });
		store.say("Dee removed", { undo: () => undefined });
		assert.deepEqual(texts(store), ["Dee removed", "Bob removed", "Cy removed"]);
	});
	it("gives its room to the next one where there are many", () => {
		const store = new ToastStore();
		for (const text of ["A", "B", "C", "D", "E"]) {
			store.say(text);
		}
		assert.deepEqual(texts(store), ["D", "E", "C"]);
	});
});
