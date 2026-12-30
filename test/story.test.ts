// What the list says of a sector, from what its agents do and what one of them last reported.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkValue, type EpochMs, type SessionId } from "@earendil-works/pi-roam/v1";
import { withReport } from "../board/changes.ts";
import { Board, BoardV8, emptyBoard } from "../board.ts";
import { type Data, taskOf } from "../kurowire.ts";
import { type Doer, storyOf } from "../rail/story.ts";
import { type Agent, CORE, type Report, type Task } from "../shapes.ts";
import { StatusStore } from "../stores/statuses.ts";
import { sure } from "../sure.ts";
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
	const now = (...doers: Doer[]) =>
		storyOf({ report: null }, doers, [])
			.lines.map(({ lead, text }) => `${lead} ${text}`.trim())
			.join(" / ");

	it("is who works, how many and on what, then who waits, and who needs the person before both", () => {
		const [ann, bob] = [doer("Ann", "working", { task: "Fix it" }), doer("Bob", "working")];
		const cy = doer("Cy", "waiting", { words: "Waiting on Ann" });
		assert.equal(now(ann, cy), "Ann · Fix it");
		assert.equal(now(bob), "Bob at work");
		assert.equal(now(ann, bob, cy), "2 at work · Fix it, Bob");
		assert.equal(now(cy, doer("Dee", "idle")), "Waiting on Ann");
		assert.equal(now(cy, { ...cy, name: "Eve" }), "2 waiting for others");
		assert.equal(now(doer("Dee", "answered")), "New answer from Dee");
		assert.equal(now(ann, doer("Dee", "needs")), "Dee needs you / Ann · Fix it");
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
			statuses.set("Bob", { run, runs: run === "working", reason: "", touchedAt, answeredAt, main: undefined });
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
		storyOf({ report: said }, doers, tasks).stands;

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
	it("is over for good once who said it said that it goes on", () => {
		const ann = doer("Ann", "answered", { askedAt: 170, answeredAt: 170 });
		for (const state of ["working", "review", "done", "blocked"] as const) {
			for (const now of [ann, doer("Ann", "working", { askedAt: 90 })]) {
				assert.equal(stands(report(state, { over: true }), [now]), false);
			}
		}
		assert.ok(stands(report("blocked"), [ann]));
	});
	it("stands while who said so is at that work, over what its helpers bring back too", () => {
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
	});
	it("is ready or blocked while its author waits for a helper, and blocked still as it hears from that one", () => {
		const waits = doer("Ann", "waiting", { askedAt: 200, answeredAt: 200 });
		const hears = doer("Ann", "working", { askedAt: 290, answeredAt: 200 });
		assert.ok(stands(report("review"), [waits], [given("Ann", "Sill", 150)]));
		assert.ok(stands(report("blocked"), [waits], [given("Ann", "Sill", 90)]));
		assert.ok(stands(report("blocked"), [hears], [given("Ann", "Sill", 90, 290)]));
	});
});

describe("how far a sector's work is", () => {
	const count = { done: 3, of: 7, by: "Ann" as SessionId, at: at(100) };
	const steps = (
		counted: typeof count | undefined,
		doers: readonly Doer[],
		tasks: Parameters<typeof storyOf>[2] = [],
	) => {
		const told = storyOf({ report: null, count: counted }, doers, tasks).steps;
		return told === null ? null : `${told.done} of ${told.of}${told.unit}`;
	};

	it("is what its agent counted, between two turns and while that waits or asks too", () => {
		for (const tone of ["working", "waiting", "needs", "answered", "idle", "stopped", "failed"] as const) {
			assert.equal(steps(count, [doer("Ann", tone, { askedAt: 200, answeredAt: 300 })]), "3 of 7", tone);
		}
	});
	it("goes once that is through, its task is answered, or who counted is there no more", () => {
		const all = { ...count, done: 7 };
		assert.equal(steps(all, [doer("Ann", "working")]), "7 of 7");
		assert.equal(steps(all, [doer("Ann", "answered")]), null);
		assert.equal(steps(count, [doer("Ann", "answered")], [given("Boss", "Ann", 50, 200)]), null);
		assert.equal(steps(count, [doer("Ann", "working")], [given("Boss", "Ann", 50)]), "3 of 7");
		assert.equal(steps(count, [doer("Ann", "answered")], [given("Boss", "Ann", 20, 90)]), "3 of 7");
		assert.equal(steps(count, [doer("Bob", "working")]), null);
	});
	it("is never a guess: a share alone says nothing", () => {
		const guess = report("working", { progress: 0.4 });
		assert.equal(storyOf({ report: guess }, [doer("Ann", "working", { askedAt: 90 })], []).steps, null);
	});
	it("is else how many of its tasks are answered, from when the first of those still open came", () => {
		const crew = [doer("Boss", "waiting"), doer("Ann", "working"), doer("Bob", "answered")];
		const [done, open] = [given("Boss", "Bob", 100, 150), given("Boss", "Ann", 100)];
		assert.equal(steps(undefined, crew, [done, open]), "1 of 2 tasks");
		assert.equal(steps(count, crew, [done, open]), "3 of 7", "what an agent counted comes first");
		assert.equal(steps(undefined, crew, [open]), null, "one task is no row of them");
		assert.equal(steps(undefined, crew, [done, given("Boss", "Ann", 100, 160)]), null);
		assert.equal(steps(undefined, crew, [given("Boss", "Bob", 10, 20), done, open]), "1 of 2 tasks");
		assert.equal(steps(undefined, crew, [done, open, given("Eve", "Fay", 100)]), "1 of 2 tasks");
		assert.equal(
			steps(undefined, crew, [done, open, { ...given("Boss", "Bob", 100, 120), state: "cancelled" }]),
			"1 of 2 tasks",
		);
	});
});

describe("a report with a count", () => {
	const me = { id: "Ann" as SessionId, sector: CORE } as Agent;
	const said = (board: Board, state: Report["state"], done?: number) =>
		withReport(board, me, report(state), {
			plan: undefined,
			count: done === undefined ? undefined : { done, of: 7, by: me.id, at: at(100) },
		});
	const kept = (board: Board) => sure(board.sectors[0]).count?.done;

	it("keeps the count until the work is through, or it is counted anew", () => {
		const begun = said(emptyBoard(at(0)), "working", 3);
		assert.equal(kept(begun), 3);
		assert.equal(kept(said(begun, "working")), 3);
		assert.equal(kept(said(begun, "blocked")), 3);
		assert.equal(kept(said(begun, "working", 4)), 4);
		for (const state of ["done", "review"] as const) {
			assert.equal(kept(said(begun, state)), undefined);
			assert.equal(kept(said(begun, state, 7)), undefined);
		}
	});
	it("is stored, and a grid from before it opens as it was", () => {
		const { sectors, groups, ...rest } = emptyBoard(at(0));
		const before = {
			...rest,
			sectors: sectors.map((each) => ({ ...each, report: report("working", { over: true }) })),
		};
		assert.equal(checkValue(BoardV8, before), undefined);
		assert.equal(checkValue(Board, { ...before, groups }), undefined);
		const { groups: _none, ...now } = said({ ...before, groups }, "working", 3);
		assert.equal(checkValue(Board, { ...now, groups }), undefined);
		assert.notEqual(checkValue(BoardV8, now), undefined);
	});
});
