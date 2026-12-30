// One finger on the grid. It moves the grid, as on a map, wherever that doesn't scroll what is under it. Held still for a
// moment it lifts what it is on, or begins a frame; let go of without a move, it asks for the menu. A tap is a press.

import type { PointerEvent } from "react";
import type { Point } from "../geometry.ts";
import type { Gesture } from "./gestures.ts";
import type { Scene } from "./scene.ts";

/** How long it is held before it lifts something, and how far it may stray meanwhile: no hand is
 * quite still, and an iPhone allows as much. */
const HOLD = { ms: 350, slack: 10 };
/** A finger that rested so long before it was lifted throws nothing. */
const RESTED_MS = 80;
/** How much its last move counts for how fast it is: one that slows down is slow. */
const LATEST = 0.8;

/** What of a note a finger may hold to lift it: its text, but for what one writes in. */
export const isHeldText = (on: Element): boolean =>
	on.closest("[data-kurowire-note]") !== null &&
	on.closest("[data-text-editor], input, textarea, [contenteditable]") === null &&
	on.closest("[data-kurowire-large]") === null;

export interface Fingering {
	/** What a tap does. */
	readonly tap: () => void;
	/** What a hold begins; nothing where only a menu comes of it, left out where a hold is the browser's: it selects text. */
	readonly hold?: (() => Gesture | undefined) | undefined;
	/** Whether something under it scrolls that way: then it does that, and the grid stays. */
	readonly scrolls: (sideways: boolean) => boolean;
	/** Asks for the menu there. */
	readonly menu: (at: PointerEvent) => void;
}

type State = "waits" | "pans" | "holds" | "drags" | "theirs";

/** `holds`: what it has once it is held; the browser isn't to scroll by it from then on (`isOurs`). */
export class Finger implements Gesture {
	readonly #scene: Scene;
	readonly #doing: Fingering;
	readonly #from: PointerEvent;
	readonly #timer: ReturnType<typeof setTimeout>;
	#state: State = "waits";
	#held: Gesture | undefined;
	#last: Point & { readonly at: number };
	/** Pixels in a millisecond. */
	#speed: Point = { x: 0, y: 0 };

	constructor(scene: Scene, from: PointerEvent, doing: Fingering) {
		this.#scene = scene;
		this.#from = from;
		this.#doing = doing;
		this.#last = { x: from.clientX, y: from.clientY, at: from.timeStamp };
		this.#timer = setTimeout(this.#onHeld, HOLD.ms);
	}

	/** Whether it is the grid's: it moves that, or holds something. */
	get isOurs(): boolean {
		return this.#state !== "waits" && this.#state !== "theirs";
	}

	readonly #onHeld = (): void => {
		const { hold } = this.#doing;
		if (hold === undefined) {
			this.#state = "theirs";
			return;
		}
		this.#state = "holds";
		this.#keep();
		this.#held = hold();
	};

	/** What it is on may be drawn anew meanwhile: the grid hears of it all the same. */
	#keep(): void {
		this.#scene.stage.current?.setPointerCapture(this.#from.pointerId);
	}

	/** Where the page heard late of what the finger did, it was no hold: that is told by when it was done. */
	#mend({ timeStamp }: PointerEvent): void {
		if (this.#state === "holds" && timeStamp - this.#from.timeStamp < HOLD.ms) {
			this.#letGo();
			this.#state = "waits";
		}
	}

	#letGo(): void {
		this.#held?.drop?.();
		this.#held = undefined;
		this.#scene.boxes.drop();
	}

	readonly move = (event: PointerEvent): void => {
		this.#mend(event);
		const [dx, dy] = [event.clientX - this.#from.clientX, event.clientY - this.#from.clientY];
		const isFar = Math.hypot(dx, dy) > HOLD.slack;
		if (this.#state === "waits" && isFar) {
			clearTimeout(this.#timer);
			this.#state = this.#doing.scrolls(Math.abs(dx) > Math.abs(dy)) ? "theirs" : "pans";
			if (this.#state === "pans") {
				this.#keep();
				this.#last = { x: event.clientX, y: event.clientY, at: event.timeStamp };
			}
		} else if (this.#state === "pans") {
			this.#pan(event);
		} else if (this.#state === "drags" || (this.#state === "holds" && isFar)) {
			this.#state = "drags";
			this.#held?.move(event);
		}
	};

	#pan({ clientX: x, clientY: y, timeStamp: at }: PointerEvent): void {
		const [dx, dy, ms] = [x - this.#last.x, y - this.#last.y, Math.max(1, at - this.#last.at)];
		const speed = (now: number, before: number) => LATEST * (now / ms) + (1 - LATEST) * before;
		this.#speed = { x: speed(dx, this.#speed.x), y: speed(dy, this.#speed.y) };
		this.#last = { x, y, at };
		this.#scene.camera.panBy(dx, dy);
	}

	readonly end = (event: PointerEvent): void => {
		clearTimeout(this.#timer);
		this.#mend(event);
		switch (this.#state) {
			case "waits":
				this.#doing.tap();
				break;
			case "pans":
				if (event.timeStamp - this.#last.at < RESTED_MS) {
					this.#scene.camera.coast(this.#speed);
				}
				break;
			case "holds":
				this.#letGo();
				this.#doing.menu(event);
				break;
			case "drags":
				this.#held?.end(event);
				break;
			case "theirs":
				break;
		}
	};

	readonly drop = (): void => {
		clearTimeout(this.#timer);
		this.#held?.drop?.();
	};
}
