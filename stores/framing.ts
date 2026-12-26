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
	type ViewSize,
	viewOf,
} from "../geometry.ts";
import { highest } from "../lists.ts";
import type { Show } from "../shapes.ts";

/** What the controls cover at each edge, in pixels, and the map in the corner: it is passed on one side or the other. */
export const INSETS: Insets = { top: 72, right: 48, bottom: 96, left: 48 };
const MAP = { right: 230, bottom: 190 };

/** The view comes at least this close to a card it shows. */
export const NEAR = 0.7;

/** The view that shows all of `boxes`, beside the map or above it, whichever shows them larger. */
export function framed(boxes: readonly Box[], size: ViewSize): Camera {
	const beside = fitted(boxes, size, { ...INSETS, right: MAP.right });
	const above = fitted(boxes, size, { ...INSETS, bottom: MAP.bottom });
	return beside.zoom >= above.zoom ? beside : above;
}

/** The view that shows one card to be read, as close as the view is at `zoom` where that will do. */
export function framedOne(box: Box, size: ViewSize, zoom: number): Camera {
	const closest = Math.min(1, Math.max(zoom, NEAR));
	const middle = fitted([box], size, INSETS, closest);
	if (middle.zoom < NEAR) {
		// Too large for the window: its middle, near enough to be read.
		const { x, y } = centreOf(box);
		return { x: x - size.width / 2 / NEAR, y: y - size.height / 2 / NEAR, zoom: NEAR };
	}
	const aside = framed([box], size);
	return isClear(box, middle, size) || aside.zoom < NEAR ? middle : aside;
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

/** Whether all of `box` is seen, with no control over it. */
export function isClear(box: Box, camera: Camera, size: ViewSize): boolean {
	const all = viewOf(camera, size);
	const [w, h] = [MAP.right / camera.zoom, MAP.bottom / camera.zoom];
	const map = { x: all.x + all.w - w, y: all.y + all.h - h, w, h };
	return isWithin(box, between(camera, size)) && !overlapping(box, map);
}

/** A view as somebody left it: how large the window was, and what they looked at. */
export interface Left extends Camera, ViewSize {
	/** Everything was in view: what it all took. */
	readonly all?: Box | undefined;
	/** Else the card in the middle of what was seen; neither: nothing was. */
	readonly on?: Placed | undefined;
}

export function leftAt(camera: Camera, { width, height }: ViewSize, boxes: readonly Placed[]): Left {
	const [size, view] = [{ width, height }, viewOf(camera, { width, height })];
	const left = { ...camera, ...size };
	// Nearer than a fit ever comes, somebody went there to read.
	if (camera.zoom <= 1 && boxes.every((box) => isWithin(box, view))) {
		return { ...left, all: boundsOf(boxes) };
	}
	const middle = centreOf(view);
	const seen = boxes.filter((box) => isLookedAt(box, between(camera, size)));
	const on = highest(seen, (box) => -Math.hypot(centreOf(box).x - middle.x, centreOf(box).y - middle.y));
	return { ...left, on };
}

/**
 * The view `left` again, as long as it shows what it showed, though the window is of another size or the card one looked
 * at was moved; `undefined`: it doesn't, so all there is should be shown.
 */
export function foundAgain(left: Left, size: ViewSize, boxes: readonly Placed[]): Camera | undefined {
	const { x, y, zoom, width, height, all, on } = left;
	if (all !== undefined) {
		const now = boundsOf(boxes);
		const isSame = now !== undefined && size.width === width && size.height === height && sameBox(now, all);
		return isSame ? { x, y, zoom } : undefined;
	}
	const card = boxes.find(({ id }) => id === on?.id);
	if (on === undefined || card === undefined) {
		return undefined;
	}
	// What was in the middle stays there.
	const here = shiftedBy({ x, y, zoom }, (width - size.width) / 2 / zoom, (height - size.height) / 2 / zoom);
	const there = shiftedBy(here, card.x - on.x, card.y - on.y);
	return [here, there].find((camera) => isLookedAt(card, between(camera, size)));
}

const sameBox = (a: Box, b: Box) => a.x === b.x && a.y === b.y && a.w === b.w && a.h === b.h;
