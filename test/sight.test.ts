// What is on a card: by how large it is on the screen, whether it is in sight, and when that is decided.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import type { Placed } from "../geometry.ts";
import { CameraStore } from "../stores/camera.ts";
import { type Cards, onPhone, SightStore } from "../stores/sight.ts";
import "./proof.ts";

const CARD = { w: 420, h: 520 };
/** Twenty in a row, 500 apart. */
const ROW: readonly Placed[] = Array.from({ length: 20 }, (_, at) => ({ id: `${at}`, x: at * 500, y: 0, ...CARD }));

describe("what is on a card", () => {
	/** Draws the next pictures, as many as are asked for, each `ms` after the one before, and says how many it were. */
	let draw: (ms?: number) => number;
	let camera: CameraStore;
	let sight: SightStore;
	let boxes: readonly Placed[];
	beforeEach(() => {
		let last = 0;
		let waiting = new Map<number, FrameRequestCallback>();
		mock.timers.enable({ apis: ["setTimeout"] });
		globalThis.requestAnimationFrame = (then) => {
			last += 1;
			waiting.set(last, then);
			return last;
		};
		globalThis.cancelAnimationFrame = (which) => waiting.delete(which);
		draw = (ms = 0) => {
			let pictures = 0;
			for (; waiting.size > 0; pictures++) {
				const now = waiting;
				waiting = new Map();
				for (const then of now.values()) {
					then(performance.now() + pictures * ms);
				}
			}
			return pictures;
		};
		boxes = ROW;
		camera = new CameraStore(() => boxes);
		camera.resize(1000, 800);
		sight = new SightStore(camera, () => boxes);
		camera.rests.subscribe(sight.look);
	});
	afterEach(() => mock.timers.reset());

	const levels = () => ROW.map(({ id }) => sight.of(id));
	const filled = () => ROW.filter(({ id }) => !sight.of(id).isBare).map(({ id }) => Number(id));

	it("is there only in sight, and a little around it, from the middle outwards", () => {
		camera.jump({ x: 4000, y: 0, zoom: 1 });
		assert.deepEqual(filled(), [], "all at once");
		assert.ok(draw() > 1, "in one picture");
		assert.deepEqual(filled(), [7, 8, 9, 10]);
	});
	it("changes only once the view rests, and not on the way", () => {
		camera.jump({ x: 0, y: 0, zoom: 1 });
		draw();
		const before = levels();
		camera.set({ x: 3000, y: 0, zoom: 1 });
		camera.set({ x: 6000, y: 0, zoom: 0.2 });
		draw();
		assert.deepEqual(levels(), before);
		mock.timers.tick(200);
		draw();
		assert.equal(sight.of("12").level, "name");
		assert.deepEqual([sight.of("0").isBare, sight.of("12").isBare], [true, false]);
	});
	it("is what it holds from further away for the one card that was pressed, while it alone is selected", () => {
		let only: Cards["only"];
		sight.goByCards(() => ({ several: new Set(["2"]), pictures: new Set(), only }));
		const says = (zoom = camera.value.zoom) => {
			camera.jump({ x: 0, y: 0, zoom });
			sight.look();
			draw();
			return ["0", "1", "2"].map((id) => sight.of(id).level);
		};
		assert.deepEqual(says(0.75), ["near", "near", "glance"]);
		assert.deepEqual(says(0.6), ["glance", "glance", "glance"]);
		only = { id: "1", card: "1" };
		assert.deepEqual(says(), ["glance", "glance", "glance"], "selected, not pressed");
		sight.choose("1");
		assert.deepEqual(says(), ["glance", "near", "glance"]);
		// Carried it says no less than it did, and one seen from afar no more.
		sight.pass("1");
		assert.deepEqual(says(), ["glance", "near", "glance"]);
		only = { id: "0", card: "0" };
		sight.choose("0");
		sight.pass("0");
		assert.deepEqual(says(), ["glance", "glance", "glance"]);
		// A row that was pressed counts for the card it is in.
		only = { id: "a row", card: "2" };
		sight.choose("a row");
		assert.deepEqual(says(), ["glance", "glance", "near"]);
		only = undefined;
		assert.deepEqual(says(), ["glance", "glance", "glance"]);
	});
	it("comes under way too where the view goes slowly, a few at a time", () => {
		const clock = mock.method(performance, "now", () => 0);
		camera.jump({ x: 0, y: 0, zoom: 1 });
		draw();
		const goTo = (x: number, at: number) => {
			clock.mock.mockImplementation(() => at);
			camera.set({ x, y: 0, zoom: 1 });
			sight.look();
			return draw();
		};
		goTo(3000, 100);
		assert.equal(sight.of("7").isBare, true, "it flew by");
		assert.ok(goTo(3010, 200) > 1);
		assert.equal(sight.of("7").isBare, false);
		clock.mock.restore();
	});
	it("is laid out anew once the view rests at another size, those in the middle first, and never on the way", () => {
		boxes = Array.from({ length: 144 }, (_, at) => ({
			...CARD,
			id: `${at}`,
			x: (at % 12) * 500,
			y: Math.floor(at / 12) * 600,
		}));
		const from = (zoom: number) => ({ x: 3000 - 500 / zoom, y: 3500 - 400 / zoom, zoom });
		camera.jump(from(0.4));
		draw();
		const zooms = () => boxes.flatMap(({ id }) => (sight.of(id).isBare ? [] : [sight.of(id).zoom]));
		assert.deepEqual([...new Set(zooms())], [0.4]);
		camera.set(from(0.35));
		sight.look();
		draw();
		assert.deepEqual([...new Set(zooms())], [0.4], "on the way");
		/** Which had it after each picture. */
		const had: string[][] = [];
		sight.subscribe(() => had.push(boxes.filter(({ id }) => sight.of(id).zoom === 0.35).map(({ id }) => id)));
		mock.timers.tick(200);
		draw();
		assert.deepEqual([...new Set(zooms())], [0.35]);
		assert.ok(had.length > 3, `in ${had.length} pictures`);
		assert.ok(had[0]?.includes("66") && !had[0].includes("40"), `${had[0]} first`);
		// Moved without another zoom nothing is laid out anew.
		had.length = 0;
		camera.jump({ ...from(0.35), x: from(0.35).x + 1 });
		draw();
		assert.equal(had.length, 0);
	});
	it("is laid out anew all at once on a phone, whose map does so by itself", () => {
		sight.goBy(onPhone);
		camera.layOut(true);
		camera.jump({ x: 0, y: 0, zoom: 0.4 });
		draw();
		camera.jump({ x: 0, y: 0, zoom: 0.3 });
		const zooms = () => [...new Set(filled().map((id) => sight.of(`${id}`).zoom))];
		assert.deepEqual(zooms(), [0.3], "before any picture");
		// What it holds has as much room there as the card is large on the screen.
		camera.jump({ x: 0, y: 0, zoom: 0.6 });
		draw();
		camera.jump({ x: 0, y: 0, zoom: 0.7 });
		draw();
		assert.deepEqual([sight.of("0").level, ...zooms()], ["near", 0.7]);
	});
	it("comes all at once where each picture with a new card is dear, and not while the view goes on by itself", () => {
		let time = 0;
		const clock = mock.method(performance, "now", () => time);
		boxes = Array.from({ length: 144 }, (_, at) => ({
			...CARD,
			id: `${at}`,
			x: (at % 12) * 500,
			y: Math.floor(at / 12) * 600,
		}));
		const many = (ms: number) => {
			camera.jump({ x: 20_000, y: 0, zoom: 0.24 });
			draw(ms);
			camera.jump({ x: 0, y: 0, zoom: 0.24 });
			return draw(ms);
		};
		assert.ok(many(16) > 8, "a few at a time");
		assert.ok(many(120) <= 3, "bit by bit, and each as dear as all of them");
		assert.equal(sight.of("0").isBare, false);

		boxes = ROW;
		camera.jump({ x: 0, y: 0, zoom: 1 });
		draw(120);
		/** Slowly, by hand. */
		const goTo = (at: number) => {
			time += 2000;
			camera.set({ x: at, y: 0, zoom: 1 });
			sight.look();
			draw(120);
		};
		goTo(300);
		assert.equal(sight.of("3").isBare, true, "it came before anybody could see it");
		goTo(600);
		assert.equal(sight.of("3").isBare, false, "it is in view, and empty");
		// As slowly, thrown.
		let x = 600;
		camera.go(() => {
			time += 2000;
			x += 200;
			if (x > 1400) {
				return;
			}
			sight.look();
			return { at: { x, y: 0, zoom: 1 } };
		});
		draw(120);
		assert.equal(sight.of("4").isBare, true, "a throw stood still for it");
		mock.timers.tick(200);
		draw(120);
		assert.equal(sight.of("4").isBare, false);
		clock.mock.restore();
	});
	it("is forgotten of a card that is gone, and unknown of one that comes", () => {
		camera.jump({ x: 0, y: 0, zoom: 1 });
		draw();
		assert.equal(sight.of("0").isBare, false);
		boxes = [];
		sight.look();
		assert.equal(sight.of("0").isBare, true);
	});
});
