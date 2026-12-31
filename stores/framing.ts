// Where the view goes so that cards are well placed in it, clear of the grid's controls; and how a view somebody left is
// found again. Pure, in the grid's units but for what is said to be in pixels.

import {
	type Box,
	boundsOf,
	type Camera,
	centreOf,
	clampZoom,
	fitted,
	type Insets,
	isLookedAt,
	isWithin,
	overlapping,
	type Placed,
	shiftedBy,
	toShow,
	type ViewSize,
	viewOf,
} from "../geometry.ts";
import type { Show } from "../shapes.ts";

/** What the controls cover at each edge, in pixels, and the map in the corner: it is passed on one side or the other. */
export const INSETS: Insets = { top: 72, right: 48, bottom: 96, left: 48 };
const MAP = { right: 230, bottom: 190 };
/** The same without the air a fit leaves around the cards: what is within it is in sight. */
const BARS: Insets = { top: 60, right: 0, bottom: 64, left: 0 };

/** The view comes at least this close to a card it shows. */
export const NEAR = 0.7;

/** The view that shows all of `boxes`, beside the map or above it, whichever shows them larger. */
export function framed(boxes: readonly Box[], size: ViewSize): Camera {
	const beside = fitted(boxes, size, { ...INSETS, right: MAP.right });
	const above = fitted(boxes, size, { ...INSETS, bottom: MAP.bottom });
	return beside.zoom >= above.zoom ? beside : above;
}

/** The view that shows one card, as close as the view is at `zoom` where that will do, and at least so near. */
export function framedOne(box: Box, size: ViewSize, zoom: number, least = NEAR): Camera {
	const closest = Math.min(1, Math.max(zoom, least));
	const middle = fitted([box], size, INSETS, closest);
	if (middle.zoom < least) {
		// Too large for the window: its middle, near enough to be read.
		const { x, y } = centreOf(box);
		return { x: x - size.width / 2 / least, y: y - size.height / 2 / least, zoom: least };
	}
	const aside = framed([box], size);
	return isClear(box, middle, size) || aside.zoom < least ? middle : aside;
}

/**
 * The view an operator asks for: of `boxes`, or with `spot` in the middle, as close as `zoom` says; else as close as shows
 * them, or as it is. `undefined`: there is nothing to see.
 */
export function guided(
	boxes: readonly Box[],
	{ size, value }: { readonly size: ViewSize; readonly value: Camera },
	{ spot, zoom }: Pick<Show, "spot" | "zoom">,
): Camera | undefined {
	const bounds = boundsOf(boxes);
	const middle = spot ?? (zoom === undefined || bounds === undefined ? undefined : centreOf(bounds));
	if (middle !== undefined) {
		const at = clampZoom(zoom ?? value.zoom);
		// The middle of what is seen between the controls, not of the window.
		const seen = between({ x: 0, y: 0, zoom: at }, size);
		const { x, y } = centreOf(seen);
		return { x: middle.x - x, y: middle.y - y, zoom: at };
	}
	const [one] = boxes;
	if (one === undefined) {
		return undefined;
	}
	return boxes.length === 1 ? framedOne(one, size, value.zoom) : framed(boxes, size);
}

/** What of the grid is seen between the controls. */
const between = (camera: Camera, size: ViewSize): Box => viewOf(camera, size, INSETS);

/** Whether all of `box` is seen, `insets` off the edges, and not under the map. */
export function isClear(box: Box, camera: Camera, size: ViewSize, insets = INSETS): boolean {
	const all = viewOf(camera, size);
	const [w, h] = [MAP.right / camera.zoom, MAP.bottom / camera.zoom];
	const map = { x: all.x + all.w - w, y: all.y + all.h - h, w, h };
	return isWithin(box, viewOf(camera, size, insets)) && !overlapping(box, map);
}

/** A view as somebody left it: how large the window was, and what it did for them. */
export interface Left extends Camera, ViewSize {
	/** It was fitted to all there was: so it is again, to whatever is there then. */
	readonly fit?: true;
	/** Else, everything was in view: what it all took. */
	readonly all?: Box | undefined;
	/** Else, the cards one looked at, that in the middle first; none: nothing was seen. */
	readonly seen?: readonly Placed[];
}

/** How far apart two views are, in pixels, and by what share one is nearer, that are one to the eye. */
const SAME = { apart: 1, nearer: 0.001 };

const isSameView = (a: Camera, b: Camera): boolean =>
	Math.hypot(a.x - b.x, a.y - b.y) * a.zoom < SAME.apart && Math.abs(a.zoom / b.zoom - 1) < SAME.nearer;

export function leftAt(camera: Camera, { width, height }: ViewSize, boxes: readonly Placed[]): Left {
	const [size, view] = [{ width, height }, viewOf(camera, { width, height })];
	const left = { ...camera, ...size };
	if (isSameView(camera, framed(boxes, size))) {
		return { ...left, fit: true };
	}
	// Nearer than a fit ever comes, somebody went there to read.
	if (camera.zoom <= 1 && boxes.every((box) => isWithin(box, view))) {
		return { ...left, all: boundsOf(boxes) };
	}
	const middle = centreOf(view);
	const away = (box: Box) => Math.hypot(centreOf(box).x - middle.x, centreOf(box).y - middle.y);
	const seen = boxes
		.filter((box) => isLookedAt(box, viewOf(camera, size, BARS)))
		.toSorted((a, b) => away(a) - away(b));
	return { ...left, seen };
}

/**
 * The view `left` again as long as it still does for one what it did, though the window is of another size, or cards came,
 * went or were moved; `undefined`: it doesn't, so all there is should be shown.
 */
export function foundAgain(left: Left, size: ViewSize, boxes: readonly Placed[]): Camera | undefined {
	const { x, y, zoom, width, height, fit, all, seen = [] } = left;
	if (fit === true) {
		return undefined;
	}
	// What was in the middle stays there.
	const here = shiftedBy({ x, y, zoom }, (width - size.width) / 2 / zoom, (height - size.height) / 2 / zoom);
	if (all !== undefined) {
		const now = boundsOf(boxes);
		const isSame = now !== undefined && size.width === width && size.height === height && sameBox(now, all);
		if (now === undefined || isSame) {
			return isSame ? here : undefined;
		}
		// Aside as far as it must, as near as it was.
		const by = toShow(now, viewOf(here, size), zoom, INSETS);
		return [here, shiftedBy(here, by.x, by.y)].find((camera) =>
			boxes.every((box) => isClear(box, camera, size, BARS)),
		);
	}
	const isSeen = ({ id }: Placed) => boxes.some((box) => box.id === id && isLookedAt(box, viewOf(here, size, BARS)));
	const [main] = seen;
	// The one in the middle, or most of several.
	if (main !== undefined && (isSeen(main) || seen.filter(isSeen).length > seen.length / 2)) {
		return here;
	}
	const card = boxes.find(({ id }) => id === main?.id);
	if (main === undefined || card === undefined) {
		return undefined;
	}
	const along = shiftedBy(here, card.x - main.x, card.y - main.y);
	// In a smaller window it may be past the edge, wherever it is.
	return isLookedAt(card, viewOf(along, size, BARS)) ? along : undefined;
}

const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
