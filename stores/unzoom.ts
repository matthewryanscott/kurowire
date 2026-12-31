// How far away one looks from, for the few things that are to look as large from anywhere: a card's edge, an uplink, the
// letters of what is seen from afar. Each has it written on itself. On the stage, above them all, it would be handed down to
// every conversation too, and each step of a zoom would have the browser style all of those anew: up to a second on a phone.

import { type RefObject, useLayoutEffect } from "react";
import { Signal } from "./signal.ts";

/** How finely it follows the zoom: by 5%, too little to see. */
const FINE = 1.05;
const STEP = Math.log(FINE);
/** Under way by 12%: nobody sees that of an edge that moves, and all that take it are styled anew each time. */
const UNDER_WAY = 1.12;
const DIGITS = 3;

/** How much larger than near something has to be drawn at `zoom` to look as large. */
export const unzoomAt = (zoom: number): string =>
	Math.exp(Math.round(Math.log(1 / zoom) / STEP) * STEP).toFixed(DIGITS);

/** The same, for what follows the view. */
export class Unzoom extends Signal {
	value = "1";

	/** `isUnderWay`: the view still moves. As it rests this is told once more. */
	follow(zoom: number, isUnderWay = false): void {
		if (isUnderWay && Math.abs(Math.log(zoom * Number(this.value))) < Math.log(UNDER_WAY)) {
			return;
		}
		const next = unzoomAt(zoom);
		if (next !== this.value) {
			this.value = next;
			this.tell();
		}
	}
}

/** Keeps it written on `element`; `there`: whether that is drawn at all. One out of sight has it from where the view rested. */
export function useUnzoom(unzoom: Unzoom, element: RefObject<HTMLElement | SVGElement | null>, there = true): void {
	useLayoutEffect(() => {
		const { current } = element;
		if (current === null || !there) {
			return;
		}
		const write = () => current.style.setProperty("--kurowire-unzoom", unzoom.value);
		write();
		return unzoom.subscribe(write);
	}, [unzoom, element, there]);
}
