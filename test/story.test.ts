// What the list says of a sector, from what its agents do and what one of them last reported.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { taskOf } from "../kurowire.ts";
import { type Doer, storyOf } from "../rail/story.ts";
import type { Report, Task } from "../shapes.ts";
import "./proof.ts";

const at = (time: number) => time as EpochMs;
const doer = (name: string, tone: Doer["tone"], more: Partial<Doer> = {}): Doer => ({
	id: name,
	name,
	tone,
	words: "",
	task: "",
	askedAt: 0,
	answeredAt: 0,
	...more,
});
const report = (state: Report["state"], more: Partial<Report> = {}): Report => ({
	text: "x",
	state,
	progress: null,
	by: "Ann",
	at: at(100),
	...more,
});
const given = (from: string, to: string, begun: number, endedAt: number | null = null) => ({
	from,
	to,
	state: endedAt === null ? ("open" as const) : ("done" as const),
	at: at(begun),
	endedAt: endedAt === null ? null : at(endedAt),
});

describe("what goes on in a sector", () => {
	const now = (...doers: Doer[]) => storyOf(null, doers, []).now;

	it("is who works, how many and on what, then who waits, and who needs the person before both", () => {
		const [ann, bob] = [doer("Ann", "working", { task: "Fix it" }), doer("Bob", "working")];
		const cy = doer("Cy", "waiting", { words: "Waiting on Ann" });
		assert.equal(now(ann, cy), "Ann · Fix it");
		assert.equal(now(bob), "Bob at work");
		assert.equal(now(ann, bob, cy), "2 at work · Fix it, Bob");
		assert.equal(now(cy, doer("Dee", "idle")), "Waiting on Ann");
		assert.equal(now(cy, { ...cy, name: "Eve" }), "2 waiting for others");
		assert.equal(now(doer("Dee", "answered")), "Nobody at work");
		assert.equal(now(ann, doer("Dee", "needs")), "Dee needs you · 1 at work");
		assert.equal(now(doer("Dee", "failed"), doer("Eve", "needs")), "2 need you");
	});
	it("is the first of the tasks an agent has, which it is at, not the newest", () => {
		const task = (title: string, begun: number, state: Task["state"] = "open") =>
			({ ...given("Boss", "Ann", begun), state, title }) as unknown as Task;
		const tasks = [task("Third", 3), task("Second", 2), task("First", 1, "done")];
		assert.equal(taskOf(tasks, "Ann")?.title, "Second");
		assert.equal(taskOf(tasks, "Bob"), undefined);
	});
});

describe("a sector's last report", () => {
	const stands = (said: Report, doers: readonly Doer[], tasks: Parameters<typeof storyOf>[2] = []) =>
		storyOf(said, doers, tasks).stands;

	it("is true while nobody has begun anything since, but for one that says it works", () => {
		const rests = [doer("Ann", "answered", { askedAt: 90, answeredAt: 110 })];
		assert.ok(stands(report("review"), rests));
		assert.ok(stands(report("done"), rests));
		assert.ok(stands(report("blocked"), rests));
		assert.equal(stands(report("working"), rests), false);
	});
	it("is no longer ready or done while anybody works, whoever said it and whenever that one began", () => {
		const reviewer = doer("Ann", "answered", { askedAt: 90, answeredAt: 110 });
		for (const askedAt of [50, 150]) {
			assert.equal(stands(report("review"), [reviewer, doer("Bob", "working", { askedAt })]), false);
			assert.equal(stands(report("done"), [reviewer, doer("Bob", "working", { askedAt })]), false);
		}
		assert.equal(stands(report("review"), [doer("Ann", "working", { askedAt: 90 })]), false);
	});
	it("stands with its progress while who said so is at that work, over what its helpers bring back too", () => {
		const said = report("working", { progress: 0.4 });
		assert.ok(stands(said, [doer("Ann", "working", { askedAt: 90 })]));
		// Told something in the middle of its run.
		assert.ok(stands(said, [doer("Ann", "working", { askedAt: 150, answeredAt: 80 })]));
		const helped = [doer("Ann", "working", { askedAt: 300, answeredAt: 200 })];
		assert.ok(stands(said, [doer("Ann", "waiting", { askedAt: 200, answeredAt: 200 })], [given("Ann", "Bob", 150)]));
		assert.ok(stands(said, helped, [given("Ann", "Bob", 150, 290)]));
		assert.equal(stands(said, helped), false, "it was through, and is at something else");
		assert.equal(stands(said, [doer("Ann", "answered"), doer("Bob", "working", { askedAt: 90 })]), false);
	});
	it("says it is blocked until work begins after that", () => {
		const ann = doer("Ann", "answered", { askedAt: 90, answeredAt: 110 });
		assert.ok(stands(report("blocked"), [ann, doer("Bob", "working", { askedAt: 50 })]));
		assert.equal(stands(report("blocked"), [ann, doer("Bob", "working", { askedAt: 150 })]), false);
		assert.equal(stands(report("blocked"), [doer("Ann", "working", { askedAt: 150, answeredAt: 110 })]), false);
	});
	it("is ready while its author waits for a helper it asked after that, not for one asked before", () => {
		const ann = doer("Ann", "waiting", { askedAt: 200, answeredAt: 200 });
		assert.ok(stands(report("review"), [ann], [given("Ann", "Sill", 150)]));
		const bob = doer("Bob", "waiting", { askedAt: 160, answeredAt: 160 });
		assert.equal(stands(report("review"), [bob], [given("Bob", "Sill", 150)]), false);
	});
});
