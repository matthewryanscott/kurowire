import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PlaceRoute } from "../phone/place.ts";
import {
	abreastAt,
	allOf,
	atCard,
	beginAt,
	levelOn,
	nearest,
	pastEnd,
	readingAt,
	restOf,
	roomOn,
	softly,
} from "../phone/sizes.ts";
import "./proof.ts";

const PHONE = { width: 390, height: 662 };
const box = (x: number, y: number, w = 420, h = 520) => ({ x, y, w, h });
/** Three beside each other, in rows. */
const many = (count: number) => Array.from({ length: count }, (_, n) => box((n % 20) * 520, Math.floor(n / 20) * 620));
const near = (one: number, other: number, by = 0.5) => assert.ok(Math.abs(one - other) < by, `${one} isn't ${other}`);

describe("the sizes of a phone's map", () => {
	it("has three cards beside each other, or one as wide as the screen", () => {
		near(abreastAt(PHONE) * 420, 108, 1);
		near(readingAt(PHONE) * 420, 390 - 16, 0.01);
		assert.equal(readingAt({ width: 440, height: 800 }), 1);
	});
	it("shows really all of it, however many there are", () => {
		const boxes = many(300);
		const camera = allOf(boxes, PHONE);
		assert.ok(camera !== undefined && camera.zoom < 0.04, JSON.stringify(camera));
		for (const { x, y, w, h } of boxes) {
			const [left, top] = [(x - camera.x) * camera.zoom, (y - camera.y) * camera.zoom];
			assert.ok(left >= 0 && top >= 0, "off the upper left");
			assert.ok(left + w * camera.zoom <= 390 && top + h * camera.zoom <= 662 - 48, "off the lower right");
		}
	});
	it("begins with a card in sight, and no more bare ground beside the cards than there has to be", () => {
		const boxes = many(300);
		const [first] = boxes;
		assert.ok(first !== undefined);
		const camera = beginAt(first, boxes, PHONE);
		near(-camera.x * camera.zoom, 12);
		near(-camera.y * camera.zoom, 16);
		near(camera.zoom, abreastAt(PHONE), 0.001);
		// A few are shown larger.
		assert.ok(beginAt(first, [first], PHONE).zoom > 0.8);
	});
	it("gives way a little past its smallest and its largest size", () => {
		const camera = { x: 0, y: 0, zoom: 1 };
		const at = { x: 100, y: 100 };
		const larger = softly(camera, 3.2, at, [0.08, 1.6]);
		assert.ok(larger.zoom > 1.6 && larger.zoom < 2.2, String(larger.zoom));
		const smaller = softly(camera, 0.02, at, [0.08, 1.6]);
		assert.ok(smaller.zoom < 0.08 && smaller.zoom > 0.04, String(smaller.zoom));
		const same = softly(camera, 0.5, at, [0.08, 1.6]);
		// What is under the finger stays there.
		near(same.x + at.x / same.zoom, 100);
	});
	it("comes back from past its end, and to a card in the middle where one reads", () => {
		const boxes = [box(0, 0), box(520, 0)];
		const bounds = { x: 0, y: 0, w: 940, h: 520 };
		assert.deepEqual(pastEnd({ x: 100, y: 0, zoom: 1 }, bounds, PHONE), { x: 0, y: 0 });
		const past = { x: -390, y: 0, zoom: 1 };
		assert.ok(pastEnd(past, bounds, PHONE).x < 0);
		const reading = readingAt(PHONE);
		const rests = restOf({ x: 480, y: 0, zoom: reading }, boxes, PHONE);
		near((520 + 210 - rests.x) * rests.zoom, 195);
		// Far off any, it stays between them.
		const between = { ...atCard(box(260, 0), boxes, PHONE, reading), zoom: reading };
		near(restOf(between, boxes, PHONE).x, between.x, 0.01);
	});
	it("finds the card nearest to a tap", () => {
		assert.equal(nearest([box(0, 0), box(520, 0)], { x: 500, y: 100 })?.x, 520);
		assert.equal(nearest([], { x: 0, y: 0 }), undefined);
	});
	it("says on a card what there is room for, less with larger letters", () => {
		const card = box(0, 0);
		const levels = [0.05, 0.15, 0.26, 0.7].map((zoom) => levelOn(card, zoom, 1));
		assert.deepEqual(levels, ["mark", "name", "glance", "near"]);
		assert.equal(levelOn(card, 0.26, 2), "name");
		assert.deepEqual(
			[520, 340, 200].map((h) => roomOn({ h }, 0.26, 1)),
			["full", "low", "flat"],
		);
	});
});

describe("where one is on a phone", () => {
	it("is the card in the address, or the map", () => {
		assert.deepEqual(PlaceRoute.parse([]), { value: undefined, inner: [] });
		assert.deepEqual(PlaceRoute.parse(["one"]), { value: "one", inner: [] });
		assert.equal(PlaceRoute.parse(["one", "more"]), undefined);
		assert.deepEqual(PlaceRoute.format("one"), ["one"]);
		assert.deepEqual(PlaceRoute.format(undefined), []);
	});
});
