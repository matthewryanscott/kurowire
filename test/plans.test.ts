// What an agent says of its plan, and how long that is true.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkValue, type EpochMs, type SessionId } from "@earendil-works/pi-roam/v1";
import { saidBy, type Telling } from "../board/plans.ts";
import { Board, BoardV9, emptyBoard } from "../board.ts";
import { cardOf } from "../dismissed.ts";
import { standingOf } from "../glance/plans.ts";
import { type Data, type Doing, doing } from "../kurowire.ts";
import type { ByPi } from "../questions/by-pi.ts";
import type { Agent, Plan } from "../shapes.ts";
import { StatusStore } from "../stores/statuses.ts";
import "./proof.ts";

const at = (time: number) => time as EpochMs;
const STEPS = ["Read", "Write", "Test"];
const planAt = (done: number, more: Partial<Plan> = {}): Plan => ({ steps: STEPS, done, at: at(100), ...more });

describe("the plan an agent says", () => {
	const says = (telling: Telling, plan?: Plan) =>
		saidBy({ id: "ann", ...(plan === undefined ? {} : { plan }) } as unknown as Agent, telling, at(200));

	it("is given once, then only how much of it is done, and says the rest itself", () => {
		const first = says({ steps: STEPS });
		assert.deepEqual([first.plan?.done, first.text, first.state], [0, "Read", "working"]);
		assert.deepEqual([first.count?.done, first.count?.of], [0, 3]);
		const next = says({ done: 2 }, first.plan);
		assert.deepEqual([next.plan?.steps, next.plan?.done, next.text, next.count?.of], [STEPS, 2, "Test", 3]);
		assert.equal(says({ text: "Nearly", done: 2 }, first.plan).text, "Nearly");
	});
	it("is all done once the work is, is another one as it is given anew, and none by an empty list", () => {
		assert.equal(says({ state: "done", text: "Through" }, planAt(1)).plan?.done, 3);
		assert.deepEqual(says({ steps: ["Else"], done: 1 }, planAt(1)).plan?.steps, ["Else"]);
		assert.equal(says({ steps: [], text: "No plan" }, planAt(1)).plan, undefined);
	});
	it("stays as it was while something else is said or counted", () => {
		const plan = planAt(1);
		assert.equal(says({ text: "Still at it" }, plan).plan, plan);
		const counted = says({ text: "Tests", done: 12, of: 40 }, plan);
		assert.deepEqual([counted.plan, counted.count?.done, counted.count?.of], [plan, 12, 40]);
	});
	it("is refused where it makes no sense, with what would", () => {
		assert.throws(() => says({ done: 4 }, planAt(1)), /has 3 steps/u);
		assert.throws(() => says({ done: 1 }), /`text`/u);
		assert.throws(() => says({ text: "x", done: 1 }), /you have none/u);
		assert.throws(() => says({ text: "x", done: 3, of: 2 }), /no more done/u);
	});
});

describe("a grid stored before there were plans", () => {
	const id = "00000000-0000-7000-8000-000000000001" as SessionId;
	const box = { x: 0, y: 0, w: 420, h: 520 };
	const who = { id, name: "Ann", role: "", brief: "", operator: false, sector: "core", cell: null, ...box };
	const ann = { ...who, spawner: null, sponsor: null, fence: null };
	const board = (agent: object) => ({ ...emptyBoard(at(1)), agents: [agent] });

	it("is one as it is, and what was stored then never had one", () => {
		const old = (agent: Parameters<typeof board>[0]) => {
			const { groups: _none, ...before } = board(agent);
			return before;
		};
		assert.equal(checkValue(BoardV9, old(ann)), undefined);
		assert.equal(checkValue(Board, board(ann)), undefined);
		assert.equal(checkValue(Board, board({ ...ann, plan: planAt(1) })), undefined);
		assert.notEqual(checkValue(BoardV9, old({ ...ann, plan: planAt(1) })), undefined);
	});
	it("is what one who is dismissed is kept as: without a plan", () => {
		const agent = { ...ann, plan: planAt(1) } as unknown as Agent;
		assert.ok(!("plan" in cardOf(emptyBoard(at(1)), agent, id).agent));
	});
});

describe("the state of one that rests", () => {
	it("is Done where nothing is left of its plan, or it had none, and else that it answered", () => {
		const statuses = new StatusStore();
		statuses.set("ann", { run: "idle", runs: false, reason: "", touchedAt: 50, answeredAt: 100, main: undefined });
		statuses.seen("ann", 100);
		const word = (plan?: Plan) => {
			const data = { agents: [{ id: "ann", plan }], tasks: [], questions: [], cells: [] } as unknown as Data;
			return doing({ data, statuses }, "ann").words;
		};
		assert.deepEqual([word(), word(planAt(3)), word(planAt(1))], ["Done", "Done", "Answered"]);
		// It has gone on to something else since, which had no plan.
		assert.equal(word(planAt(1, { over: true })), "Done");
	});
	it("is that it needs one while what it asked by Pi's own way is open, whatever comes first of it", () => {
		const statuses = new StatusStore();
		const rests = { run: "idle", runs: false, reason: "", touchedAt: 50, answeredAt: 100, main: undefined } as const;
		const data = { agents: [], tasks: [], questions: [], cells: [] } as unknown as Data;
		const tones = () => ["ann", "bob"].map((one) => doing({ data, statuses }, one).tone);
		statuses.set("ann", rests);
		const asks = (words: string): ByPi => ({ words, rows: [] });
		statuses.asked(
			new Map([
				["ann", asks("Asks you: What is it called?")],
				["bob", asks("Asks you: Which one?")],
			]),
		);
		statuses.set("bob", rests);
		assert.deepEqual(tones(), ["needs", "needs"]);
		assert.equal(doing({ data, statuses }, "ann").words, "Asks you: What is it called?");
		// Its next run is what it does then.
		statuses.set("bob", { ...rests, run: "working", runs: true });
		statuses.asked(new Map([["bob", asks("Asks you: Which one?")]]));
		assert.deepEqual(tones(), ["idle", "working"]);
	});
});

describe("how a plan stands", () => {
	const stands = (plan: Plan, tone: Doing["tone"], answeredAt = 0, tasks: Parameters<typeof standingOf>[2] = []) =>
		standingOf(plan, { tone, answeredAt }, tasks);
	const looks = (...args: Parameters<typeof stands>) => stands(...args).look;

	it("goes only while its agent works on it", () => {
		assert.equal(looks(planAt(1), "working"), "goes");
		assert.equal(looks(planAt(1), "waiting"), "waits");
		assert.equal(looks(planAt(1), "idle"), "old");
		assert.equal(looks(planAt(1, { over: true }), "working"), "old");
		assert.equal(looks(planAt(3), "working"), "done");
	});
	it("ends a moment after the work: all of it done, its task answered, or left for something else", () => {
		assert.equal(stands(planAt(3), "working").until, Number.POSITIVE_INFINITY);
		assert.equal(stands(planAt(3), "answered", 500).until, 6500);
		assert.equal(stands(planAt(1), "idle", 500).until, Number.POSITIVE_INFINITY);
		assert.equal(stands(planAt(1), "idle", 500, [{ at: at(50), endedAt: at(500) }]).until, 6500);
		assert.equal(stands(planAt(1, { over: true }), "idle", 500).until, 6500);
		// A task of before says nothing of it.
		assert.equal(stands(planAt(1), "idle", 500, [{ at: at(50), endedAt: at(90) }]).until, Number.POSITIVE_INFINITY);
	});
});
