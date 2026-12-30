// How far away one looks from, for the few things that are to look as large from anywhere: a card's edge, an uplink, the
// letters of what is seen from afar. Each has it written on itself. On the stage, above them all, it would be handed down to
// every conversation too, and each step of a zoom would have the browser style all of those anew: up to a second on a phone.

import { type RefObject, useLayoutEffect } from "react";
import { Signal } from "./signal.ts";

/** How finely it follows the zoom: by 5%, too little to see. */
const FINE = 1.05;
const STEP = Math.log(FINE);
const DIGITS = 3;

/** How much larger than near something has to be drawn to look as large. */
export class Unzoom extends Signal {
	value = "1";

	follow(zoom: number): void {
		const next = Math.exp(Math.round(Math.log(1 / zoom) / STEP) * STEP).toFixed(DIGITS);
		if (next !== this.value) {
			this.value = next;
			this.tell();
		}
	}
}

/** Keeps it written on `element`; `there`: whether that is drawn at all. */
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
