// How a page grows out of its card on the map and goes back into it, and how it follows the fingers that take it away: one
// that pulls it down by its name, or two that close on it. All of it is one transform, which the compositor does: the page
// is drawn once.

import { type PointerEvent, type RefObject, useEffect, useLayoutEffect, useRef } from "react";

type Ref = RefObject<HTMLElement | null>;

/** Elanor's `movement.navigation`. */
const GROW = { duration: 300, easing: "cubic-bezier(0.25, 1, 0.5, 1)" } as const;
/** How long going back takes, and for how long card and page show through each other: as one steps in, and as one is out. */
const BACK = 280;
const COMES = 50;
const OVER = 100;
/** With less motion it only comes. */
const FADE = 120;
const SHOWS: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const WHOLE: Keyframe = { transform: "none" };
/** Where there is no card to come from: a little smaller than the screen. */
const AIR = 0.08;

/** How far its name goes before it is pulled, how far before it lets go, and how fast that is, in pixels and milliseconds. */
const PULL = { from: 8, least: 90, speed: 0.5 };
/** How much of the way it follows, and how much smaller it gets after so many pixels. */
const FOLLOWS = { part: 0.7, smaller: 0.12, over: 500 };
/** How close two fingers come, of how far apart they were, before it lets go, and how much of that is seen. */
const PINCH = { leaves: 0.72, part: 0.45 };

const isStill = (): boolean => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The page as large as fits into `card`, in the middle of it. */
function asIn(card: DOMRectReadOnly | undefined, { clientWidth: w, clientHeight: h }: Element): Keyframe {
	const part = 1 - 2 * AIR;
	const { left, top, width, height } = card ?? new DOMRectReadOnly(w * AIR, h * AIR, w * part, h * part);
	const size = Math.min(width / w, height / h);
	const [x, y] = [left + (width - w * size) / 2, top + (height - h * size) / 2];
	return { transform: `translate(${x}px, ${y}px) scale(${size})` };
}

/** Comes in over `card`, and grows from there to all of the screen. */
export function grow(page: HTMLElement, card: DOMRectReadOnly | undefined): void {
	if (isStill()) {
		page.animate(SHOWS, { duration: FADE });
		return;
	}
	page.animate([asIn(card, page), WHOLE], GROW);
	page.animate(SHOWS, { duration: COMES });
}

/** Goes back into `card`; `true` once it is there, `false`: something else was done with it meanwhile. */
export async function shrink(page: HTMLElement, card: DOMRectReadOnly | undefined): Promise<boolean> {
	if (isStill()) {
		return true;
	}
	const fill = "forwards";
	page.animate([WHOLE, asIn(card, page)], { ...GROW, duration: BACK, fill });
	const fades = page.animate(SHOWS.toReversed(), { duration: OVER, delay: BACK - OVER, fill });
	return await fades.finished.then(
		() => true,
		() => false,
	);
}

/** Lets go of `layer`, which a finger had moved: it goes to its place, or on into its card, from where it was. */
function letGo(layer: HTMLElement): void {
	const from = layer.style.transform;
	layer.style.transform = "";
	if (from !== "") {
		layer.animate([{ transform: from }, WHOLE], GROW);
	}
}

/** What a name does that is pulled down: the page follows it, and past a point it is left by that. */
export function usePull(layer: Ref, onLeave: () => void) {
	const pull = useRef<{ readonly y: number; readonly t: number; by: number }>(undefined);
	/** Whether the press that ends was a pull: the click after it is none. */
	const wasPull = useRef(false);
	const onPointerDown = ({ clientY: y, timeStamp: t }: PointerEvent) => {
		pull.current = { y, t, by: 0 };
		wasPull.current = false;
	};
	const onPointerMove = (event: PointerEvent) => {
		const going = pull.current;
		if (going === undefined || layer.current === null) {
			return;
		}
		going.by = event.clientY - going.y;
		if (going.by <= PULL.from && !wasPull.current) {
			return;
		}
		if (!wasPull.current && event.isTrusted) {
			event.currentTarget.setPointerCapture(event.pointerId);
		}
		wasPull.current = true;
		const by = Math.max(0, going.by);
		const size = 1 - Math.min(1, by / FOLLOWS.over) * FOLLOWS.smaller;
		layer.current.style.setProperty("transform", `translateY(${by * FOLLOWS.part}px) scale(${size})`);
	};
	const onEnd = ({ timeStamp, type }: PointerEvent) => {
		const going = pull.current;
		pull.current = undefined;
		if (going === undefined || !wasPull.current || layer.current === null) {
			return;
		}
		letGo(layer.current);
		const speed = going.by / Math.max(1, timeStamp - going.t);
		if (type === "pointerup" && (going.by > PULL.least || speed > PULL.speed)) {
			onLeave();
		}
	};
	return {
		pulls: { onPointerDown, onPointerMove, onPointerUp: onEnd, onPointerCancel: onEnd },
		wasPull,
	};
}

const apart = ([a, b]: TouchList): number =>
	a === undefined || b === undefined ? 0 : Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);

/** Two fingers that close on a page leave it, as they leave anything near on a map. */
export function usePinchOut(layer: Ref, onLeave: () => void): void {
	const leaves = useRef(onLeave);
	useLayoutEffect(() => {
		leaves.current = onLeave;
	});
	useEffect(() => {
		const element = layer.current;
		if (element === null) {
			return;
		}
		const heard = new AbortController();
		const { signal } = heard;
		let from = 0;
		let part = 1;
		const onStart = ({ touches }: TouchEvent) => {
			from = touches.length === 2 ? apart(touches) : 0;
			part = 1;
		};
		const onMove = (event: TouchEvent) => {
			if (from === 0 || event.touches.length !== 2) {
				return;
			}
			if (event.cancelable) {
				event.preventDefault();
			}
			part = Math.min(1, apart(event.touches) / from);
			element.style.transform = `scale(${1 - (1 - part) * PINCH.part})`;
		};
		const onEnd = () => {
			if (from === 0) {
				return;
			}
			from = 0;
			letGo(element);
			if (part < PINCH.leaves) {
				leaves.current();
			}
		};
		element.addEventListener("touchstart", onStart, { passive: true, signal });
		element.addEventListener("touchmove", onMove, { passive: false, signal });
		element.addEventListener("touchend", onEnd, { signal });
		element.addEventListener("touchcancel", onEnd, { signal });
		return () => heard.abort();
	}, [layer]);
}
