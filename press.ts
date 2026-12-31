// Where the last two presses went down. The browser calls two clicks a double click by their place on the screen alone:
// one that closes a list and one that then lands on what was under it would be one too.

import { type MouseEvent, type PointerEvent as ReactPointerEvent, useEffect } from "react";

let last: EventTarget | null = null;
let before: EventTarget | null = null;
let seen: Event | undefined;
/** Whether the last press was a finger's. */
let finger = false;
/** The pointer that is down, all that it went down on, and when one was lifted last. */
let down: number | undefined;
let under: readonly EventTarget[] = [];
let liftedAt = Number.NEGATIVE_INFINITY;
/** A finger's click comes a moment after it is lifted. */
const LATE = 80;

/** Follows the presses while a grid is on the page. */
export function usePresses(): void {
	useEffect(() => {
		const onDown = (event: PointerEvent) => {
			// Several grids may be on the page, one of them shown: each press counts once.
			if (event === seen) {
				return;
			}
			seen = event;
			finger = event.pointerType === "touch";
			before = last;
			last = event.target;
			down = event.pointerId;
			under = event.composedPath();
		};
		const onUp = ({ pointerId }: PointerEvent) => {
			if (pointerId === down) {
				down = undefined;
				liftedAt = performance.now();
			}
		};
		// Before all else: what goes on with a press may keep the end of it to itself.
		const ends = ["pointerup", "pointercancel"] as const;
		document.addEventListener("pointerdown", onDown, true);
		for (const end of ends) {
			globalThis.addEventListener(end, onUp, true);
		}
		return () => {
			document.removeEventListener("pointerdown", onDown, true);
			for (const end of ends) {
				globalThis.removeEventListener(end, onUp, true);
			}
		};
	}, []);
}

/** Whether a button or a finger is down anywhere on the page. */
export const isDown = (): boolean => down !== undefined;

/** Whether something in `element` is being pressed: what took its place now would take the press from it. */
export const isPressed = (element: Element | null): boolean =>
	element !== null && under.includes(element) && (down !== undefined || performance.now() - liftedAt < LATE);

/** Whether the last press was a finger's: that is one only once it is lifted, as it may go on to move the grid. */
export const byFinger = (): boolean => finger;

/** What a press on a card does: at once by a mouse, for a finger once it was a tap (`finger.ts`). */
export const onPress = <T extends Element>(press: (event: MouseEvent<T>) => void) => ({
	onPointerDownCapture: (event: ReactPointerEvent<T>): void => {
		if (event.pointerType !== "touch") {
			press(event);
		}
	},
	onClickCapture: (event: MouseEvent<T>): void => {
		// One made by the keys is no tap.
		if (finger && event.detail > 0) {
			press(event);
		}
	},
});

/** Whether both presses of a double click went down on `element` itself. */
export const twiceOn = (element: Element): boolean => last === element && before === element;

/** Whether both presses of a double click went down in `element`. */
export const twiceIn = (element: Element): boolean =>
	[last, before].every((target) => target instanceof Node && element.contains(target));
