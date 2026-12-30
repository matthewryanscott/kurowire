// How much of the page a phone's keyboard takes. No browser says that: it is by how much the page is lower than it was at
// this width without one. That holds in a page of its own, and where another page shows Pi in a frame and makes that lower.

import { useSyncExternalStore } from "react";
import { Signal } from "../stores/signal.ts";
import { writes } from "../writing.ts";

/** In pixels, as Pi has it: more than what the bars of a browser come and go by, less than any keyboard. */
export const LEAST = 150;
/** How long it takes to go once nobody writes any more. */
const GOES_MS = 700;

class KeyboardStore extends Signal {
	/** In pixels; 0: it is down. */
	height = 0;
	#width = 0;
	/** The highest the page was at this width since somebody writes. */
	#full = 0;
	/** When a field was left last. */
	#leftAt = Number.NEGATIVE_INFINITY;

	/** Looks from now on. Only where one writes with a finger: a window made lower with the mouse is just lower. */
	begin(): void {
		if (matchMedia("(pointer: coarse)").matches) {
			this.#measure();
			document.addEventListener("focusout", this.#onLeave, true);
			visualViewport?.addEventListener("resize", this.#measure);
			addEventListener("resize", this.#measure);
		}
	}

	readonly #onLeave = (): void => {
		this.#leftAt = performance.now();
	};

	readonly #measure = (): void => {
		const { width, height, scale } = visualViewport ?? { width: innerWidth, height: innerHeight, scale: 1 };
		// In pixels of the screen: two fingers that zoom the page make what is seen of it smaller, not the page.
		const [wide, high] = [Math.round(width * scale), Math.round(height * scale)];
		// Only who writes has a keyboard. A browser tells a tab behind another one of all the screen first, and of its own
		// room there only as it is shown: that much lower a page may get by itself.
		const isUp = writes() || performance.now() - this.#leftAt < GOES_MS;
		this.#full = isUp && wide === this.#width ? Math.max(this.#full, high) : high;
		this.#width = wide;
		const gone = this.#full - high;
		const now = gone > LEAST ? gone : 0;
		if (now !== this.height) {
			this.height = now;
			this.tell();
		}
	};
}

let store: KeyboardStore | undefined;
/** The page's own, begun as it is asked for first. */
export function keyboard(): KeyboardStore {
	if (store === undefined) {
		store = new KeyboardStore();
		store.begin();
	}
	return store;
}

/** Whether it is up. How high it is changes in many steps as it rises: nothing is drawn for each of them. */
export function useKeyboardUp(): boolean {
	const now = keyboard();
	return useSyncExternalStore(now.subscribe, () => now.height > 0);
}
