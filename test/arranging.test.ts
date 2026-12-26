// How an operator puts things in their places without seeing them: beside something, in a line, tidied up; and how a person
// takes that back.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type EpochMs, sessionOf, type ThingId, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { arrange, overlapsOf, placed, putBackTo, shown, spotAt, standingIn } from "../board/arranging.ts";
import { deskOf } from "../board/desk.ts";
import { type Board, emptyBoard } from "../board.ts";
import { briefing } from "../briefing.ts";
import type { Agent, Arrangement, Pin } from "../shapes.ts";
import { guided } from "../stores/framing.ts";
import { sure } from "../sure.ts";
import "./proof.ts";

const id = (name: string) => sessionOf(name as WorkspaceId);
const agent = (name: string, x: number, y: number, more: Partial<Agent> = {}): Agent => ({
	id: id(name),
	name,
	role: "",
	brief: "",
	operator: false,
	sector: "core",
	cell: null,
	x,
	y,
	w: 420,
	h: 520,
	spawner: null,
	sponsor: null,
	fence: null,
	...more,
});
const note: Pin = {
	id: "plan",
	thing: "t" as ThingId,
	kind: "k" as never,
	name: "Plan",
	sector: "core",
	scope: "grid",
	grows: true,
	x: 0,
	y: 2000,
	w: 340,
	h: 300,
};
const cell = { id: "web", name: "Web", hue: "blue", sector: "core", x: 3000, y: 0, goal: "", spawner: null } as const;
const on: Board = {
	...emptyBoard(0 as EpochMs),
	agents: [
		agent("Boss", 0, 0, { operator: true }),
		agent("Ann", 100, 100),
		agent("Bob", 0, 0, { cell: "web" }),
		agent("Cy", 0, 0, { sector: "side" }),
	],
	pins: [note],
	cells: [cell],
};
const at = (time: number, operator = "Boss") => ({
	id: `a${time}`,
	operator: id(operator),
	by: operator,
	at: time as EpochMs,
});
/** The grid arranged as `how` says, a minute into its life. */
const made = (how: Arrangement, board = on, time = 60_000) => arrange(board, how, at(time));
const spotOf = (board: Board, one: string) => {
	const { x, y, w, h } = sure(standingIn(board, "core").find((each) => each.id === one));
	return { x, y, w, h };
};
const place = (...items: Extract<Arrangement, { kind: "place" }>["items"]): Arrangement => ({ kind: "place", items });

describe("an operator that can't see the grid", () => {
	it("is told what stands where and what lies over what, an agent in a cell with that", () => {
		const all = standingIn(on, "core");
		assert.deepEqual(
			all.map(({ name, kind, holds }) => [name, kind, holds]),
			[
				["Boss", "agent", []],
				["Ann", "agent", []],
				["Plan", "note", []],
				["Web", "cell", [id("Bob")]],
			],
		);
		assert.deepEqual(overlapsOf(all), [[id("Boss"), id("Ann")]]);
	});
	it("is told that it can arrange it, and nobody else is", () => {
		const told = (who: string) => briefing(sure(deskOf(on, id(who))), "grid");
		assert.match(told("Boss"), /where things stand \(layout\).*what the person sees now \(views\)/u);
		assert.doesNotMatch(told("Ann"), /layout|line_up|views/u);
	});
	it("puts something on one side of another, and next to that where the place is taken", () => {
		const beside = (side: "right" | "left" | "above" | "below", gap?: number) => {
			const next = made(
				place({ id: id("Ann"), beside: { id: id("Boss"), side, ...(gap === undefined ? {} : { gap }) } }),
			);
			const { x, y } = spotOf(next, id("Ann"));
			return [x, y];
		};
		assert.deepEqual(
			[beside("right"), beside("left")],
			[
				[520, 0],
				[-520, 0],
			],
		);
		assert.deepEqual(
			[beside("above"), beside("below", 0)],
			[
				[0, -580],
				[0, 520],
			],
		);
		const full = { ...on, agents: [...on.agents, agent("Dee", 520, 0)] };
		const next = made(place({ id: id("Ann"), beside: { id: id("Boss"), side: "right" } }), full);
		assert.deepEqual(overlapsOf(standingIn(next, "core")), []);
		assert.equal(spotOf(next, id("Ann")).x, 520, "it is on that side still");
		// Beside one in a cell is beside the cell.
		assert.equal(spotAt(on, "core", { w: 300, h: 300 }, { id: id("Bob"), side: "right" }).x, 3000 + 340 + 100);
	});
	it("places many one after the other, each by where those before it went", () => {
		const next = made(
			place(
				{ id: id("Boss"), x: 1000, y: 1000 },
				{ id: id("Ann"), beside: { id: id("Boss"), side: "right" }, w: 300, h: 300 },
				{ id: "plan", beside: { id: id("Ann"), side: "right" } },
				{ id: "web", beside: { id: "plan", side: "below" } },
			),
		);
		assert.deepEqual(
			[id("Boss"), id("Ann"), "plan", "web"].map((one) => [spotOf(next, one).x, spotOf(next, one).y]),
			[
				[1000, 1000],
				[1520, 1000],
				[1920, 1000],
				[1920, 1360],
			],
		);
		assert.deepEqual([spotOf(next, id("Ann")).w, sure(next.pins[0]).grows], [300, true]);
		assert.equal(sure(made(place({ id: "plan", h: 500 })).pins[0]).grows, false, "it was sized");
	});
	it("lines them up in a row, a column or a grid, clear of what stands there", () => {
		const line = (as: "row" | "column" | "grid", more = {}) =>
			made({ kind: "line", ids: [id("Boss"), id("Ann"), "plan"], as, ...more });
		const spots = (board: Board) =>
			[id("Boss"), id("Ann"), "plan"].map((one) => [spotOf(board, one).x, spotOf(board, one).y]);
		assert.deepEqual(spots(line("row")), [
			[0, 0],
			[520, 0],
			[1040, 0],
		]);
		assert.deepEqual(spots(line("column", { gap: 20, x: 40 })), [
			[40, 0],
			[40, 540],
			[40, 1080],
		]);
		assert.deepEqual(spots(line("grid")), [
			[0, 0],
			[520, 0],
			[0, 580],
		]);
		const inTheWay = { ...on, agents: [...on.agents, agent("Dee", 600, 0)] };
		const next = made({ kind: "line", ids: [id("Boss"), id("Ann")], as: "row" }, inTheWay);
		assert.deepEqual(overlapsOf(standingIn(next, "core")), []);
	});
	it("tidies a sector up as the person's own button does", () => {
		const linked = {
			...on,
			links: [
				{ a: id("Boss"), b: id("Bob") },
				{ a: id("Boss"), b: id("Ann") },
			],
		};
		const next = made({ kind: "tidy", sector: "core" }, linked);
		assert.deepEqual(overlapsOf(standingIn(next, "core")), []);
		assert.ok(spotOf(next, "web").x > spotOf(next, id("Boss")).x, "the cell isn't in the column after it");
		assert.equal(sure(next.agents.find(({ name }) => name === "Cy")).x, 0, "another sector was tidied too");
	});
	it("is told why something can't be put there", () => {
		assert.throws(() => made(place({ id: id("Bob"), x: 1, y: 1 })), /Bob is a row of the cell Web/u);
		assert.throws(() => made(place({ id: "web", w: 500 })), /the cell Web is as large as what is in it/u);
		assert.throws(
			() => made(place({ id: id("Ann"), beside: { id: id("Cy"), side: "left" } })),
			/Cy stands in another/u,
		);
		assert.throws(() => made({ kind: "line", ids: [id("Ann"), id("Cy")], as: "row" }), /different sectors/u);
		assert.throws(() => made(place({ id: "gone", x: 1 })), /not on the grid/u);
		const far = made(place({ id: id("Ann"), x: 999_900, y: 0 }));
		assert.throws(() => made(place({ id: "plan", beside: { id: id("Ann"), side: "right" } }), far), /over the edge/u);
		assert.throws(
			() => made({ kind: "line", ids: [id("Ann"), id("Boss")], as: "row" }, far),
			/over the edge of the grid, which ends 1000000 units/u,
		);
	});
});

describe("what an operator arranged", () => {
	const back = (board: Board, all = standingIn(board, "core")) => {
		const { from, to } = sure(board.arranged.at(-1));
		return putBackTo({ from: to, to: from }, all);
	};
	it("is kept with where it all stood, and is one while the operator goes on", () => {
		const first = made(place({ id: id("Ann"), x: 900, y: 0 }));
		const second = made(place({ id: id("Ann"), x: 1800, y: 0 }, { id: "plan", w: 500, h: 400 }), first, 90_000);
		assert.equal(second.arranged.length, 1);
		assert.deepEqual(back(second), [
			{ id: id("Ann"), x: 100, y: 100 },
			{ id: "plan", x: 0, y: 2000, w: 340, h: 300, grows: true },
		]);
		const again = placed(second, new Map(back(second).map(({ id: one, ...to }) => [one as string, to])));
		assert.equal(sure(again.pins[0]).grows, true, "it no longer grows");
		assert.equal(made(place({ id: id("Ann"), x: 1, y: 1 }), second, 900_000).arranged.length, 2, "much later");
		const others = arrange(second, place({ id: id("Boss"), x: 1, y: 1 }), at(91_000, "Ann"));
		assert.equal(others.arranged.length, 2, "another operator's");
		assert.equal(made(place({ id: id("Ann"), x: 100, y: 100 })), on, "nothing moved");
	});
	it("is another once any of it was moved or taken back, whatever the operator goes on with", () => {
		const first = made(place({ id: id("Ann"), x: 900, y: 0 }));
		const undone = placed(first, new Map([[id("Ann"), { x: 100, y: 100 }]]));
		const next = made(place({ id: id("Boss"), x: 0, y: 900 }), undone, 61_000);
		assert.deepEqual(
			next.arranged.map(({ from }) => from.map(({ id: one }) => one)),
			[[id("Ann")], [id("Boss")]],
		);
	});
	it("leaves alone what a person has moved since", () => {
		const next = made(place({ id: id("Ann"), x: 900, y: 0 }, { id: "plan", x: 900, y: 900 }));
		const moved = { ...next, pins: next.pins.map((pin) => ({ ...pin, x: 77 })) };
		assert.deepEqual(back(moved), [{ id: id("Ann"), x: 100, y: 100 }]);
		assert.equal(made(place({ id: "plan", x: 0, y: 0 }), moved, 61_000).arranged.length, 2);
	});
});

describe("a view an operator asks for", () => {
	const size = { width: 1200, height: 800 };
	const value = { x: 0, y: 0, zoom: 0.8 };
	it("is of what it names where that stands, an agent in a cell there", () => {
		assert.deepEqual(shown(on, { ids: [id("Bob"), id("Ann")] }, "side"), { sector: "core", ids: ["web", id("Ann")] });
		assert.deepEqual(shown(on, { ids: [], zoom: 1 }, "core"), { sector: "core", ids: [], zoom: 1 });
		assert.throws(() => shown(on, { ids: [id("Ann"), id("Cy")] }, "core"), /Cy stands in another sector/u);
		assert.throws(() => shown(on, { ids: [], sector: "gone" }, "core"), /closed/u);
	});
	it("has it in the middle, as close as asked", () => {
		const boxes = standingIn(on, "core");
		const spot = guided([], { size, value }, { spot: { x: 500, y: 500 }, zoom: 1 });
		// Between the controls the middle is a little higher than the window's.
		assert.deepEqual(spot, { x: -100, y: 112, zoom: 1 });
		assert.equal(sure(guided([], { size, value }, { spot: { x: 0, y: 0 } })).zoom, 0.8, "as close as it is");
		assert.equal(sure(guided(boxes, { size, value }, { zoom: 0.3 })).zoom, 0.3);
		assert.equal(sure(guided(boxes.slice(0, 1), { size, value }, {})).zoom, 0.8);
		assert.ok(sure(guided(boxes, { size, value }, {})).zoom < 0.4);
		assert.equal(guided([], { size, value }, {}), undefined);
	});
});
