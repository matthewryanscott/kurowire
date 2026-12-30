// Two fingers on a screen: they move the grid and zoom it at once, as on a map and as on Pi's own board. One finger is what
// a mouse is, until a second one comes: then whatever the first began is dropped.

import { useEffect } from "react";
import { type Camera, type Point, shiftedBy, zoomedTo } from "../geometry.ts";
import { byFinger } from "../press.ts";
import type { Pointer } from "./pointer.ts";
import type { Now, Scene } from "./scene.ts";

type Two = readonly [Point, Point];

const middleOf = ([a, b]: Two): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
/** Never none: two fingers can't be in one place. */
const spanOf = ([a, b]: Two): number => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

/** `camera` once two fingers went from `from` to `to`: what was between them is between them still. */
export function pinched(camera: Camera, from: Two, to: Two): Camera {
	const [before, after] = [middleOf(from), middleOf(to)];
	const near = zoomedTo(camera, (camera.zoom * spanOf(to)) / spanOf(from), before);
	return shiftedBy(near, (before.x - after.x) / near.zoom, (before.y - after.y) / near.zoom);
}

/** The two fingers of a pinch, where they were and what the grid showed then. */
interface Pinch {
	readonly ids: readonly [number, number];
	readonly from: Two;
	readonly camera: Camera;
}

/** The fingers on the stage. They are heard before anything that is under them, so that a second one is a press on nothing. */
class Fingers {
	readonly #scene: Scene;
	readonly #stage: HTMLElement;
	readonly #down = new Map<number, Point & { readonly on: EventTarget | null }>();
	#pinch: Pinch | undefined;
	/** Whether there were two, until another first one comes: the last to be lifted is no press either. */
	#wereTwo = false;
	/** What was selected before the first of them came down. */
	#before: Pick<Now, "picked" | "selected"> | undefined;

	readonly #pointer: Pointer;
	/** Whether this one only stopped the grid. */
	#isStop = false;

	constructor(scene: Scene, stage: HTMLElement, pointer: Pointer) {
		this.#scene = scene;
		this.#pointer = pointer;
		this.#stage = stage;
	}

	/** Whether two came down, and not all are lifted since. */
	get #holds(): boolean {
		return this.#scene.pinching.current;
	}

	readonly onDown = (event: PointerEvent): void => {
		const { target: on, pointerId, clientX: x, clientY: y } = event;
		if (event.pointerType !== "touch") {
			return;
		}
		if (event.isPrimary) {
			// There is no other one on the screen, whatever wasn't heard of the last.
			this.#down.clear();
			this.#letGo();
		}
		// The first is the grid's where it comes down on it. A second one counts wherever it does.
		if (this.#down.size === 0 && !(on instanceof Node && this.#stage.contains(on))) {
			return;
		}
		if (this.#down.size === 0) {
			this.#wereTwo = false;
			this.#isStop = this.#pointer.halt();
			this.#before = this.#scene.now();
		}
		this.#down.set(pointerId, { x, y, on });
		if (this.#down.size === 1) {
			return;
		}
		event.stopPropagation();
		if (!this.#holds) {
			this.#begin();
		}
	};

	#begin(): void {
		const [first, second] = [...this.#down];
		if (first === undefined || second === undefined || this.#before === undefined) {
			return;
		}
		const [[one, a], [other, b]] = [first, second];
		// As when the browser takes a finger for itself: each thing on the grid knows how to drop what that began.
		const init = { bubbles: true, pointerId: one, pointerType: "touch", isPrimary: true };
		a.on?.dispatchEvent(new PointerEvent("pointercancel", init));
		// What it was on may be drawn no more: an uplink goes on in another sector, without the card it comes from.
		this.#pointer.cancel();
		this.#scene.setPicked(this.#before.picked);
		this.#scene.setSelected(this.#before.selected);
		this.#wereTwo = true;
		this.#scene.pinching.current = true;
		this.#pinch = { ids: [one, other], from: [this.#at(a), this.#at(b)], camera: this.#scene.camera.value };
	}

	#at({ x, y }: Point): Point {
		const { left, top } = this.#stage.getBoundingClientRect();
		return { x: x - left, y: y - top };
	}

	readonly onMove = (event: PointerEvent): void => {
		const { pointerId, clientX: x, clientY: y } = event;
		const was = this.#down.get(pointerId);
		if (was === undefined) {
			return;
		}
		this.#down.set(pointerId, { x, y, on: was.on });
		if (!this.#holds) {
			return;
		}
		event.stopPropagation();
		const [a, b] = this.#pinch?.ids.map((id) => this.#down.get(id)) ?? [];
		if (this.#pinch !== undefined && a !== undefined && b !== undefined) {
			const { camera, from } = this.#pinch;
			this.#scene.camera.set(pinched(camera, from, [this.#at(a), this.#at(b)]));
		}
	};

	/** One is lifted, or the browser took it. The one that is left does nothing. */
	readonly onUp = (event: PointerEvent): void => {
		// That one is told by ourselves.
		if (!(event.isTrusted && this.#down.delete(event.pointerId) && this.#holds)) {
			return;
		}
		event.stopPropagation();
		this.#letGo();
	};

	#letGo(): void {
		this.#pinch = undefined;
		this.#scene.pinching.current = this.#down.size > 0;
	}

	/**
	 * The browser neither scrolls nor zooms the page by what the grid has, and what was under it isn't clicked. It takes only
	 * this for a no: that the pointer was heard of doesn't count.
	 */
	readonly onTouch = (event: TouchEvent): void => {
		// What lies beside the grid scrolls as it likes.
		const isOurs = event.target instanceof Node && this.#stage.contains(event.target);
		if (isOurs && event.cancelable && (this.#wereTwo || this.#isStop || this.#pointer.hasFinger)) {
			event.preventDefault();
		}
	};
}

/** What is Kurowire's on the page: the grid with what floats over it, its menus, and its windows. */
const OURS = "[data-kurowire-look]";
/** While one of its windows is open, all of the page is behind that. */
const WINDOW = "[data-kurowire-dialog]";

/**
 * A trackpad's pinch there never zooms the page: it would be stuck so, as the grid takes the one that brings it back. For
 * fingers its stylesheet says the same (`kurowire.module.css`).
 */
export function useStillPage(): void {
	useEffect(() => {
		const onPinch = (event: Event) => {
			const isPinch = !(event instanceof WheelEvent) || event.ctrlKey;
			const isOurs = event.target instanceof Element && event.target.closest(OURS) !== null;
			if (isPinch && (isOurs || document.querySelector(WINDOW) !== null)) {
				event.preventDefault();
			}
		};
		const heard = new AbortController();
		for (const kind of ["wheel", "gesturestart", "gesturechange"]) {
			document.addEventListener(kind, onPinch, { capture: true, passive: false, signal: heard.signal });
		}
		return () => heard.abort();
	}, []);
}

export function useFingers(scene: Scene, pointer: Pointer): void {
	const { stage, pinching } = scene;
	useEffect(() => {
		const element = stage.current;
		if (element === null) {
			return;
		}
		const { onDown, onMove, onUp, onTouch } = new Fingers(scene, element, pointer);
		const heard = new AbortController();
		const first = { capture: true, signal: heard.signal };
		addEventListener("pointerdown", onDown, first);
		addEventListener("pointermove", onMove, first);
		addEventListener("pointerup", onUp, first);
		addEventListener("pointercancel", onUp, first);
		// Around the grid, not on it: on a page that came up as wide as a tablet, Chromium doesn't ask the grid's own element,
		// and scrolls a note's text from under the finger that lifted it.
		const around = element.parentElement ?? element;
		for (const kind of ["touchstart", "touchmove", "touchend"] as const) {
			around.addEventListener(kind, onTouch, { ...first, passive: false });
		}
		// A link or a picture under a finger that is held: the browser would carry that instead, and take the finger for it.
		const onCarried = (event: DragEvent) => (byFinger() ? event.preventDefault() : undefined);
		element.addEventListener("dragstart", onCarried, first);
		return () => {
			heard.abort();
			pinching.current = false;
		};
	}, [scene, stage, pinching, pointer]);
}
