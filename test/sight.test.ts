// What is on a card: by how large it is on the screen, whether it is in sight, and when that is decided.
import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it, mock } from "node:test";
import type { Placed } from "../geometry.ts";
import { CameraStore } from "../stores/camera.ts";
import { type Level, levelAt, SightStore } from "../stores/sight.ts";

const CARD = { w: 420, h: 520 };
/** Twenty in a row, 500 apart. */
const ROW: readonly Placed[] = Array.from({ length: 20 }, (_, at) => ({ id: `${at}`, x: at * 500, y: 0, ...CARD }));

describe("what is on a card", () => {
	/** Draws the next pictures, as many as are asked for, and says how many it were. */
	let draw: () => number;
	let camera: CameraStore;
	let sight: SightStore;
	let boxes: readonly Placed[];
	beforeEach(() => {
		let waiting: FrameRequestCallback[] = [];
		mock.timers.enable({ apis: ["setTimeout"] });
		globalThis.requestAnimationFrame = (then) => waiting.push(then);
		globalThis.cancelAnimationFrame = () => {
			waiting = [];
		};
		draw = () => {
			let pictures = 0;
			for (; waiting.length > 0; pictures++) {
				const now = waiting;
				waiting = [];
				for (const then of now) {
					then(performance.now());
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

	it("goes by how large it is on the screen", () => {
		const seen = [1, 0.5, 0.49, 0.22, 0.2, 0.12, 0.1].map((zoom) => levelAt(CARD, zoom));
		assert.deepEqual(seen, ["near", "near", "glance", "glance", "name", "name", "mark"] satisfies Level[]);
		// One that is low has less room.
		assert.deepEqual([levelAt({ w: 420, h: 60 }, 0.4), levelAt({ w: 420, h: 100 }, 0.45)], ["name", "glance"]);
	});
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
	it("is forgotten of a card that is gone, and unknown of one that comes", () => {
		camera.jump({ x: 0, y: 0, zoom: 1 });
		draw();
		assert.equal(sight.of("0").isBare, false);
		boxes = [];
		sight.look();
		assert.equal(sight.of("0").isBare, true);
	});
});
