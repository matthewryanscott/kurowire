// How much a card says by how large it is on the screen: one table for the desk and the phone.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isWide, type Level, levelAtDesk, levelOn, roomOn, rowsOn } from "../stores/levels.ts";
import { sure } from "../sure.ts";
import "./proof.ts";

const CARD = { w: 420, h: 520 };
/** A group as large as Ghost had one on his phone. */
const GROUP = { w: 620, h: 716 };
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
		rowsOn(GROUP, { zoom, letters }, { corner, many, of: "notes" });
	it("are whole ones: all of them, or as many as leave a place for how many more there are", () => {
		// 310 wide and 358 high, as on Ghost's phone.
		assert.equal(rows(0.5, 4), 4);
		assert.equal(rows(0.5, 40), 14);
		assert.equal(rows(0.25, 40), 6);
	});
	it("are none where only one would be there, unless that is all", () => {
		const low = { w: 620, h: 280 };
		const on = (many: number) => rowsOn(low, usual(0.25), { corner: 14, many, of: "notes" });
		assert.deepEqual([on(5), on(1)], [0, 1]);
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
		for (const kind of ["notes", "agents"] as const) {
			for (const letters of [1, 1.3, 1.5]) {
				for (const card of cards) {
					const all = ZOOMS.map((zoom) => rowsOn(card, { zoom, letters }, { corner: 14, many: 90, of: kind }));
					assert.deepEqual(
						all,
						all.toSorted((a, b) => a - b),
						`${kind} on ${card.w} with ${letters}`,
					);
				}
			}
		}
	});
	it("are fewer in a cell, whose agents have faces, as one comes near", () => {
		const both = (["notes", "agents"] as const).map((of) => rowsOn(GROUP, usual(0.7), { corner: 14, many: 40, of }));
		assert.ok(sure(both[0]) > sure(both[1]), `${both}`);
	});
	it("are fewer with larger letters and rounder corners", () => {
		assert.ok(rows(0.4, 40, 1.5) < rows(0.4, 40));
		assert.ok(rows(0.4, 40, 1, 60) < rows(0.4, 40));
	});
	it("come from where a name has room beside its sign", () => {
		assert.deepEqual([isWide(GROUP, usual(0.2), false), isWide(GROUP, usual(0.22), false)], [false, true]);
		assert.equal(isWide(GROUP, usual(0.2), true), true);
	});
});
