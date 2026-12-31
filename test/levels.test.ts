// How much a card says by how large it is on the screen: one table for the desk and the phone.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	FULL,
	facesOn,
	glanceOn,
	isWide,
	type Level,
	levelAtDesk,
	levelOn,
	noteOn,
	roomOn,
	rowsOn,
	saysOn,
} from "../stores/levels.ts";
import { sure } from "../sure.ts";
import "./proof.ts";

const CARD = { w: 420, h: 520 };
/** A group as large as Ghost had one on his phone. */
const GROUP = { w: 620, h: 716 };
/** A usual corner, and a short name beside its sign. */
const PLAIN = { corner: 14, name: 5, isNarrow: false };
const usual = (zoom: number, was?: Level) => ({ zoom, letters: 1, was });
/** From the furthest one can be to the nearest, each a hundredth nearer. */
const ZOOMS = Array.from({ length: 320 }, (_, n) => 0.05 * 1.01 ** n);
const RANK: readonly Level[] = ["mark", "name", "glance", "near"];

describe("what a card says", () => {
	it("goes by how large it is on the screen", () => {
		const seen = [1, 0.5, 0.49, 0.22, 0.2, 0.12, 0.1].map((zoom) => levelAtDesk(CARD, usual(zoom)));
		assert.deepEqual(seen, ["near", "near", "glance", "glance", "name", "name", "mark"] satisfies Level[]);
		// One that is low has less room.
		const low = [levelAtDesk({ w: 420, h: 60 }, usual(0.4)), levelAtDesk({ w: 420, h: 100 }, usual(0.45))];
		assert.deepEqual(low, ["name", "glance"]);
	});
	it("goes by that alone on a phone, however large it is on the grid, and is less with larger letters", () => {
		assert.deepEqual(
			[0.05, 0.15, 0.26, 0.7].map((zoom) => levelOn(CARD, usual(zoom))),
			["mark", "name", "glance", "near"],
		);
		assert.deepEqual([levelOn(CARD, usual(0.4)), levelOn(GROUP, usual(0.4))], ["glance", "near"]);
		assert.equal(levelOn(CARD, { zoom: 0.26, letters: 2 }), "name");
		// As wide as the screen one can read, however large they are.
		assert.deepEqual(
			[1.5, 2, 3].map((letters) => levelOn(CARD, { zoom: 0.8, letters })),
			["near", "near", "near"],
		);
		assert.deepEqual(
			[520, 340, 200].map((h) => roomOn({ h }, usual(0.26))),
			["full", "low", "flat"],
		);
	});
	it("is never less as it comes nearer, and stays a little longer on its way away", () => {
		for (const levels of [levelOn, levelAtDesk]) {
			let was: Level | undefined;
			const goes = (zoom: number): Level => {
				was = levels(CARD, usual(zoom, was));
				return was;
			};
			const near = ZOOMS.map(goes);
			const away = ZOOMS.toReversed().map(goes).toReversed();
			for (const [n, level] of near.entries()) {
				assert.ok(RANK.indexOf(level) >= RANK.indexOf(near[n - 1] ?? "mark"), `less at ${ZOOMS[n]}`);
				assert.ok(RANK.indexOf(sure(away[n])) >= RANK.indexOf(level), `less on its way away at ${ZOOMS[n]}`);
			}
			// Each of the three steps ends some six hundredths further away than it begins.
			const later = near.filter((level, n) => level !== away[n]).length;
			assert.ok(later >= 15 && later <= 21, `${later} of them are others`);
		}
	});
	it("doesn't go back and forth where a view rests right on a step", () => {
		const at = 200 / CARD.w;
		let was: Level | undefined;
		const seen = [1, 0.99, 1.005, 0.97, 1.01, 0.96].map((by) => {
			was = levelOn(CARD, usual(at * by, was));
			return was;
		});
		assert.deepEqual(new Set(seen), new Set(["near"]));
		assert.equal(levelOn(CARD, usual(at * 0.93, was)), "glance");
	});
});

describe("the rows on a card that holds several", () => {
	const rows = (zoom: number, many: number, letters = 1, corner = 14) =>
		rowsOn(GROUP, { zoom, letters }, { ...PLAIN, corner, many, of: "notes" }).rows;
	it("are all of them where they can just be read, else as many as a finger hits, and how many more there are", () => {
		// 310 wide and 358 high, as on Ghost's phone.
		assert.deepEqual([rows(0.5, 4), rows(0.5, 9)], [4, 9]);
		assert.equal(rows(0.5, 40), 5);
		assert.equal(rows(0.25, 40), 4);
	});
	it("are lower on a card that is low for its width, and none where a count of the others would have no room", () => {
		const on = (many: number, h: number) => rowsOn({ w: 620, h }, usual(0.4), { ...PLAIN, many, of: "notes" }).rows;
		assert.equal(on(12, 400), 2);
		assert.deepEqual([on(5, 280), on(5, 220), on(1, 220)], [1, 0, 1]);
	});
	it("have each as many lines of what it says as the others, more as one comes nearer or the fewer they are", () => {
		const lines = (zoom: number, many: number) => rowsOn(GROUP, usual(zoom), { ...PLAIN, many, of: "notes" }).lines;
		assert.deepEqual([lines(0.22, 5), lines(0.47, 5), lines(0.7, 5)], [0, 1, 3]);
		assert.ok(lines(0.47, 2) > lines(0.47, 5) && lines(0.47, 5) >= lines(0.47, 12));
	});
	it("never say that there is one more: that has the room itself", () => {
		for (const zoom of ZOOMS) {
			for (const many of [2, 5, 9]) {
				assert.notEqual(many - rows(zoom, many), 1, `${many} at ${zoom}`);
			}
		}
	});
	it("never get fewer as one comes nearer, however large the card is and the letters are", () => {
		const cards = [GROUP, { w: 280, h: 700 }, { w: 340, h: 480 }, { w: 900, h: 600 }];
		const kinds = (["notes", "agents"] as const).flatMap((of) => [4, 90].map((many) => ({ of, many })));
		for (const letters of [1, 1.3, 1.5]) {
			for (const card of cards) {
				const some = ZOOMS.filter((zoom) => zoom * card.w >= 90 * letters);
				for (const kind of kinds) {
					const seen = some.map((zoom) => {
						const isNarrow = (zoom * card.w) / letters < 130;
						return rowsOn(card, { zoom, letters }, { corner: 14, name: 20, isNarrow, ...kind }).rows;
					});
					const sorted = seen.toSorted((a, b) => a - b);
					assert.deepEqual(seen, sorted, `${JSON.stringify(kind)} on ${card.w} with ${letters}`);
				}
			}
		}
	});
	it("are there on a narrow card too, below its name: some of a group's notes, and a cell's agents if all have room", () => {
		const narrow = (of: "notes" | "agents", many: number) => {
			const how = { corner: 14, name: 15, isNarrow: true, many, of };
			return rowsOn({ w: 420, h: 480 }, usual(110 / 420), how);
		};
		assert.deepEqual([narrow("notes", 9).rows, narrow("notes", 2).rows], [1, 2]);
		assert.deepEqual([narrow("agents", 9).rows, narrow("agents", 2).rows], [0, 2]);
		assert.deepEqual([narrow("notes", 2).named, narrow("notes", 9).named], [2, 2]);
	});
	it("are faces alone on a small cell, as many as stand in two lines", () => {
		const faces = (wide: number, letters = 1) => facesOn({ w: 420, h: 440 }, { zoom: wide / 420, letters }, 14);
		assert.deepEqual([faces(60), faces(95), faces(125), faces(125, 1.5)], [0, 3, 8, 3]);
	});
	it("are more in a cell, whose agents are rather seen than hit", () => {
		const both = (["notes", "agents"] as const).map(
			(of) => rowsOn(GROUP, usual(0.7), { ...PLAIN, many: 40, of }).rows,
		);
		assert.ok(sure(both[0]) < sure(both[1]), `${both}`);
	});
	it("say less with larger letters, and are fewer with rounder corners", () => {
		const lines = (letters: number) =>
			rowsOn(GROUP, { zoom: 0.5, letters }, { ...PLAIN, many: 2, of: "notes" }).lines;
		assert.ok(lines(1.5) < lines(1), `${lines(1.5)} of ${lines(1)}`);
		assert.ok(rows(0.53, 40, 1, 60) < rows(0.53, 40));
	});
	it("come from where a name has room beside its sign", () => {
		assert.deepEqual([isWide(GROUP, usual(0.2), false), isWide(GROUP, usual(0.22), false)], [false, true]);
		assert.equal(isWide(GROUP, usual(0.2), true), true);
	});
});

describe("the words on a card", () => {
	const phone = (zoom: number, { asked = 60, came = FULL, plan = false } = {}) =>
		glanceOn(CARD, usual(zoom), { corner: 14, plan, asked, came }).split(" ").map(Number);
	const atDesk = (zoom: number, { asked = 60, came = FULL, works = false } = {}) =>
		saysOn(CARD, usual(zoom), { corner: 14, asked, came, works });
	it("have most of it for what came of what an agent was asked, and what is over for that where little did", () => {
		assert.deepEqual(phone(150 / CARD.w), [2, 6]);
		assert.deepEqual(phone(150 / CARD.w, { came: 2, asked: 600 }), [6, 2]);
		assert.deepEqual(phone(150 / CARD.w, { asked: 5 }), [1, 7]);
		// The first words of what it was asked say nothing: whole, or in two lines at least.
		assert.deepEqual([atDesk(150 / CARD.w), atDesk(0.45)], ["all 0 5 0", "all 2 6 0"]);
		assert.equal(atDesk(0.45, { works: true, came: 0, asked: 600 }), "all 6 0 0");
	});
	it("are what came of it alone on a phone where there is room for one of both", () => {
		assert.deepEqual(phone(100 / CARD.w), [0, 2]);
		assert.deepEqual(phone(140 / CARD.w).map(Math.sign), [1, 1]);
	});
	it("are no fewer as one comes nearer", () => {
		const some = ZOOMS.filter((zoom) => zoom * CARD.w >= 90 && zoom < 0.49);
		for (const said of [{}, { came: 2, asked: 900 }, { asked: 5 }, { asked: 900 }]) {
			for (const all of [
				some.map((zoom) => phone(zoom, said)),
				some.map((zoom) => atDesk(zoom, said).split(" ").slice(1, 3).map(Number)),
			]) {
				const lines = all.map(([asked = 0, came = 0]) => asked + came);
				const wide = some.findIndex((zoom) => zoom * CARD.w >= 130);
				// A name that goes beside its face there makes room, and one that goes below its state takes some.
				for (const part of [lines.slice(0, wide), lines.slice(wide)]) {
					assert.deepEqual(
						part,
						part.toSorted((a, b) => a - b),
						JSON.stringify([said, lines]),
					);
				}
			}
		}
	});
	it("begin below a note's name, which has a second line where it needs one", () => {
		const note = (zoom: number, name: number, letters = 1) => noteOn(CARD, { zoom, letters }, { corner: 14, name });
		assert.deepEqual([note(0.4, 12).named, note(0.4, 40).named, note(0.4, 400).named], [1, 2, 2]);
		assert.ok(note(0.4, 40).lines < note(0.4, 12).lines && note(0.4, 12).lines > 8);
		assert.ok(note(0.4, 12, 1.5).lines < note(0.4, 12).lines);
		assert.equal(noteOn({ w: 420, h: 100 }, usual(0.4), { corner: 14, name: 12 }).lines, 0);
	});
});
