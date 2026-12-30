// How large the map is shown on a phone, how far it goes, and what there is room for on a card then. Pure, in the grid's units
// but for what is said to be in pixels.

import { type Box, boundsOf, type Camera, centreOf, type Point, type ViewSize } from "../geometry.ts";
import type { Level } from "../stores/sight.ts";

/** How wide an agent's card is on the grid as it comes, and how far one is from the next. */
const CARD = 420;
const PITCH = 520;
/** What is left free beside a card that fills the width, in pixels. */
const BESIDE = 8;
/** From afar three stand beside each other; where there is more room, one for each so many pixels. */
const ABREAST = { least: 3, each: 150, edge: 60 };
/** Below this size a card is seen among others, and not by itself. */
const AMONG = 0.6;
/** So far out one comes at the least; as far as it takes to see all of it where there is more. */
const LEAST = 0.08;
const MOST = 1.6;
/** Beyond its end the map follows so much of the finger. */
export const TOUGH = 0.35;
/** Narrower than this on the screen, no finger hits a card. */
export const HIT = 46;

/** The size at which one card fills the width. */
export const readingAt = ({ width }: ViewSize): number => Math.min(1, (width - 2 * BESIDE) / CARD);
/** The size at which three stand beside each other. */
export function abreastAt({ width }: ViewSize): number {
	const many = Math.max(ABREAST.least, Math.round(width / ABREAST.each));
	return width / (many * PITCH - (PITCH - CARD) + ABREAST.edge);
}

/** `at` in the middle of a view of `size`. */
export const around = ({ x, y }: Point, { width, height }: ViewSize, zoom: number): Camera => ({
	x: x - width / 2 / zoom,
	y: y - height / 2 / zoom,
	zoom,
});

/** What is left free around all of it, in pixels: the thumb's line is at its foot. */
const ALL = { sides: 24, ends: 100, foot: 20 };
/** All of it, however many there are. */
export function allOf(boxes: readonly Box[], size: ViewSize): Camera | undefined {
	const bounds = boundsOf(boxes);
	if (bounds === undefined) {
		return undefined;
	}
	const zoom = Math.min(readingAt(size), (size.width - ALL.sides) / bounds.w, (size.height - ALL.ends) / bounds.h);
	const { x, y } = centreOf(bounds);
	return around({ x, y: y + ALL.foot / zoom }, size, zoom);
}

/** The least and the most it is zoomed to. */
export const rangeOf = (boxes: readonly Box[], size: ViewSize): readonly [least: number, most: number] => [
	Math.min(LEAST, allOf(boxes, size)?.zoom ?? LEAST),
	MOST,
];

/** What stays free of cards at the sides and at the ends as one looks at some of them, and what the thumb's line covers. */
const EDGE = { sides: 12, ends: 16, foot: 60 };
/** `box` at `zoom`, in the middle, but never with more bare ground beside the cards than there has to be. */
export function atCard(box: Box, boxes: readonly Box[], size: ViewSize, zoom: number): Camera {
	const camera = around(centreOf(box), size, zoom);
	const bounds = boundsOf(boxes);
	if (zoom >= AMONG || bounds === undefined) {
		return camera;
	}
	/** Where a view of `view` pixels begins, `edge` of them bare, over cards that go from `from` on for `long`. */
	const keep = (value: number, [from, long]: readonly [number, number], [view, edge]: readonly [number, number]) =>
		long * zoom + 2 * edge <= view
			? from + long / 2 - view / 2 / zoom
			: Math.min(Math.max(value, from - edge / zoom), from + long + (edge - view) / zoom);
	return {
		x: keep(camera.x, [bounds.x, bounds.w], [size.width, EDGE.sides]),
		y: keep(camera.y, [bounds.y, bounds.h], [size.height - EDGE.foot, EDGE.ends]),
		zoom,
	};
}

/** Where one begins: three beside each other, with `box` in sight; fewer cards are shown larger. */
export const beginAt = (box: Box, boxes: readonly Box[], size: ViewSize): Camera =>
	atCard(box, boxes, size, Math.min(readingAt(size), Math.max(abreastAt(size), allOf(boxes, size)?.zoom ?? 0)));

/** `camera` at `zoom`, what is under `at` staying there; past its ends it gives way a little. */
export function softly(camera: Camera, zoom: number, at: Point, [least, most]: readonly [number, number]): Camera {
	const end = Math.min(most, Math.max(least, zoom));
	const next = end * (zoom / end) ** TOUGH;
	return {
		x: camera.x + at.x / camera.zoom - at.x / next,
		y: camera.y + at.y / camera.zoom - at.y / next,
		zoom: next,
	};
}

/** So much of a screen past the last cards the map goes with the finger. */
const PAST = 0.3;
/** How far the view is past that. */
export function pastEnd({ x, y, zoom }: Camera, bounds: Box | undefined, { width, height }: ViewSize): Point {
	if (bounds === undefined) {
		return { x: 0, y: 0 };
	}
	const over = (value: number, from: number, long: number, view: number) => {
		// What is smaller than the screen may stand anywhere in it.
		const least = Math.min(from - view * PAST, from + long - view);
		const most = Math.max(from + long - view * (1 - PAST), from);
		return value < least ? value - least : Math.max(0, value - most);
	};
	return {
		x: over(x, bounds.x, bounds.w, width / zoom),
		y: over(y, bounds.y, bounds.h, height / zoom),
	};
}

/** At reading size the map stops at a card that is so near the middle, in pixels; that far off, it counts as that size. */
const MAGNET = { px: 90, zoom: 0.14 };
/** Where the map comes to rest: back from past its end, and at reading size with a card in the middle. */
export function restOf(camera: Camera, boxes: readonly Box[], size: ViewSize): Camera {
	const [least, most] = rangeOf(boxes, size);
	const { width, height } = size;
	const zoom = Math.min(most, Math.max(least, camera.zoom));
	const kept = zoom === camera.zoom ? camera : softly(camera, zoom, { x: width / 2, y: height / 2 }, [least, most]);
	const past = pastEnd(kept, boundsOf(boxes), size);
	const to = { x: kept.x - past.x, y: kept.y - past.y, zoom };
	const reading = readingAt(size);
	if (Math.abs(Math.log(zoom / reading)) >= MAGNET.zoom) {
		return to;
	}
	const middle = to.x + width / 2 / zoom;
	const [near] = boxes
		.filter((box) => box.y < to.y + height / zoom && box.y + box.h > to.y)
		.map((box) => box.x + box.w / 2)
		.toSorted((a, b) => Math.abs(a - middle) - Math.abs(b - middle));
	return near === undefined || Math.abs(near - middle) * zoom >= MAGNET.px
		? to
		: { x: near - width / 2 / reading, y: to.y + (height / 2) * (1 / zoom - 1 / reading), zoom: reading };
}

/** The box nearest to `at`. */
export function nearest<T extends Box>(boxes: readonly T[], { x, y }: Point): T | undefined {
	const away = (box: Box) =>
		Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h));
	return boxes.reduce<T | undefined>(
		(best, box) => (best === undefined || away(box) < away(best) ? box : best),
		undefined,
	);
}

/** How wide a card is on the screen, in pixels, from which on it says more. */
const NAMED = 46;
const GLANCED = 90;
const READ = 260;

/** What there is room for on a card of that size at `zoom`; `letters`: how much larger than usual they are. */
export function levelOn({ w }: Pick<Box, "w">, zoom: number, letters: number): Level {
	if (w * zoom >= READ) {
		return "near";
	}
	// Larger letters need more room: as if the card were that much smaller.
	const wide = (w * zoom) / letters;
	if (wide < NAMED) {
		return "mark";
	}
	return wide < GLANCED ? "name" : "glance";
}

/** How high a card is for one line of what it does, and for its role and a second line. */
const HIGH = { line: 68, more: 100 };
/** How much of a glance there is room for by how high a card is: a `flat` one has the least. */
export type Room = "full" | "low" | "flat";
export function roomOn({ h }: Pick<Box, "h">, zoom: number, letters: number): Room {
	const high = (h * zoom) / letters;
	if (high < HIGH.line) {
		return "flat";
	}
	return high < HIGH.more ? "low" : "full";
}
