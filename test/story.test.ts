// What the list says of a sector, from what its agents do and what one of them last reported.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { EpochMs } from "@earendil-works/pi-roam/v1";
import { type Data, taskOf } from "../kurowire.ts";
import { type Doer, storyOf } from "../rail/story.ts";
import type { Report, Task } from "../shapes.ts";
import { StatusStore } from "../stores/statuses.ts";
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
});

describe("the task an agent is at", () => {
	const task = (title: string, way: Parameters<typeof given>) => ({ ...given(...way), title }) as unknown as Task;
	const build = task("Build it", ["Boss", "Bob", 100_000]);
	/** What Bob is at, after his session's row said each of `rows`: when he was last told something, and last answered. */
	const isAt = (
		tasks: readonly Task[],
		rows: readonly (readonly [run: "working" | "idle", touched: number, answered: number])[],
		frozen = false,
	) => {
		const statuses = new StatusStore();
		for (const [run, touchedAt, answeredAt] of rows) {
			statuses.set("Bob", { run, reason: "", touchedAt, answeredAt, main: undefined });
		}
		const data = { tasks, settings: { frozen } } as unknown as Data;
		return taskOf({ data, statuses }, "Bob")?.title;
	};

	it("is the one it was given at rest, whatever it is told meanwhile, and the first of those that waited", () => {
		assert.equal(isAt([build], [["working", 100_500, 90_000]]), "Build it");
		assert.equal(
			isAt(
				[build],
				[
					["working", 100_500, 90_000],
					["working", 300_000, 90_000],
				],
			),
			"Build it",
		);
		const second = task("Second", ["Boss", "Bob", 110_000]);
		assert.equal(isAt([second, build], [["working", 150_100, 150_000]]), "Build it");
		assert.equal(isAt([second, build], [["working", 100_500, 90_000]]), "Build it");
		assert.equal(isAt([build], [["idle", 90_000, 90_000]]), "Build it", "it comes next");
	});
	it("isn't one that waits while it talks with the person", () => {
		const talks = ["working", 95_000, 90_000] as const;
		assert.equal(isAt([build], [talks]), undefined);
		assert.equal(isAt([build], [talks, ["working", 105_000, 90_000]]), undefined, "told a second thing");
		assert.equal(isAt([build], [["working", 300_000, 90_000]]), undefined, "the page came later: it can't be known");
	});
	it("isn't one that waits for a helper while it does another, and is it once that helper is through", () => {
		const helper = (ended?: number) => task("Look it up", ["Bob", "Cy", 110_000, ended]);
		const second = task("Second thing", ["Boss", "Bob", 130_000]);
		assert.equal(isAt([build, helper(), second], [["working", 130_500, 120_000]]), "Second thing");
		assert.equal(isAt([build, helper()], [["working", 130_500, 120_000]]), undefined, "the person asked something");
		assert.equal(isAt([build, helper()], [["idle", 120_000, 120_000]]), "Build it");
		assert.equal(isAt([build, helper(140_000)], [["working", 140_100, 120_000]]), "Build it");
	});
	it("isn't one it has answered, which stays open while the grid is frozen", () => {
		assert.equal(isAt([build], [["idle", 120_000, 120_000]], true), undefined);
		assert.equal(isAt([build], [["working", 130_000, 120_000]], true), undefined);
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
	it("is no longer ready or done while anybody works, nor ever again once somebody else was at it", () => {
		const reviewer = doer("Ann", "answered", { askedAt: 90, answeredAt: 110 });
		for (const state of ["review", "done"] as const) {
			const seen = (...doers: Doer[]) => stands(report(state), [reviewer, ...doers]);
			assert.equal(seen(doer("Bob", "working", { askedAt: 50 })), false);
			assert.equal(seen(doer("Bob", "working", { askedAt: 150 })), false);
			assert.equal(seen(doer("Bob", "answered", { askedAt: 170, answeredAt: 170 })), false);
			assert.equal(seen(doer("Bob", "stopped", { askedAt: 150, answeredAt: 80 })), false);
			assert.ok(seen(doer("Bob", "stopped", { askedAt: 80, answeredAt: 70 })));
			assert.ok(seen(doer("New", "idle", { askedAt: 150 })), "one that was only added began nothing");
		}
		assert.equal(stands(report("review"), [doer("Ann", "working", { askedAt: 90 })]), false);
	});
	it("is over for good once who said it was through with a task it got since", () => {
		const ann = doer("Ann", "answered", { askedAt: 170, answeredAt: 170 });
		for (const state of ["review", "done", "blocked"] as const) {
			assert.equal(stands(report(state), [ann], [given("Boss", "Ann", 150, 170)]), false);
			assert.ok(stands(report(state), [ann], [given("Boss", "Ann", 90, 170)]), "the one it was at as it said so");
		}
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
	it("says it is blocked until its author goes on, whoever else begins beside it", () => {
		const ann = doer("Ann", "answered", { askedAt: 90, answeredAt: 110 });
		for (const askedAt of [50, 150]) {
			assert.ok(stands(report("blocked"), [ann, doer("Bob", "working", { askedAt })]));
			assert.ok(stands(report("blocked"), [ann, doer("Bob", "answered", { askedAt, answeredAt: 170 })]));
		}
		assert.ok(stands(report("blocked"), [doer("Ann", "working", { askedAt: 90 })]));
		assert.equal(stands(report("blocked"), [doer("Ann", "working", { askedAt: 150, answeredAt: 110 })]), false);
	});
	it("is ready or blocked while its author waits for a helper, and blocked still as it hears from that one", () => {
		const waits = doer("Ann", "waiting", { askedAt: 200, answeredAt: 200 });
		const hears = doer("Ann", "working", { askedAt: 290, answeredAt: 200 });
		assert.ok(stands(report("review"), [waits], [given("Ann", "Sill", 150)]));
		assert.ok(stands(report("blocked"), [waits], [given("Ann", "Sill", 90)]));
		assert.ok(stands(report("blocked"), [hears], [given("Ann", "Sill", 90, 290)]));
		assert.equal(stands(report("blocked"), [hears]), false);
	});
});
