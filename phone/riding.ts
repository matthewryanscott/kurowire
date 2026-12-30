// What stands on a phone's keyboard comes up with it. The phone says late how high it is, and in many steps: laid out for
// each of them the box would dip behind it and come up again. So conversation and box rise together by one transform, as high
// as it was last time; what is told on the way is waited out, and the page is laid out once, at the end. Down it is the same
// the other way round. Where nothing is known of it yet, that is left to the phone.

import { type RefObject, useEffect } from "react";
import { keyOf } from "../kept-key.ts";
import { focused, writeIn } from "../writing.ts";
import { keyboard } from "./keyboard.ts";

/** The keyboard's own time and curve on an iPhone. */
const RISE = { duration: 250, easing: "cubic-bezier(0.38, 0.7, 0.125, 1)" } as const;
/** How long nothing new came before what was told last counts. */
const TOLD_MS = 120;
/** How long one waits for a keyboard that was expected: with keys of metal none comes. */
const NONE_MS = 900;
/** How high it is taken to be in a page of its own where none was seen yet: an iPhone's, with its line of words. */
const USUAL = 336;
/** So near where it stands already, nothing is moved. */
const SAME = 1;
/** How far a finger may move, and how long it may stay, and still have tapped. */
const TAP = { px: 10, ms: 400 } as const;
/** What stands on it keeps clear of it by so much, and by a line of the phone's own small letters: a browser lays one over the page there, and tells nobody. */
const CLEAR = 8;
const SMALL_LETTERS = "font: -apple-system-caption1; line-height: normal;";
/** What Pi's own box keeps clear of its foot. */
const OWN = 6;

const FIELD = "[data-composer-field]";
const WRITES = "input:not([type=checkbox], [type=radio]), textarea, [contenteditable=''], [contenteditable=true]";
const RIDES = "[data-kurowire-page]:not([inert]) [data-kurowire-rides]";

const isWritten = (target: EventTarget | null | undefined): boolean =>
	target instanceof HTMLElement && target.matches(WRITES);
/** Whether one writes now, in a note's own tree too. */
const writes = (): boolean => isWritten(focused());
/** In a frame, as inside Radius's page: some browsers tell nothing of a keyboard there. */
const isFramed = (): boolean => globalThis.parent !== globalThis.self;
const keptAs = () => keyOf(`keyboard.${innerWidth}`);
/** How high it was last; 0: none is expected, or nothing is known of it. */
const known = (): number => Number(localStorage.getItem(keptAs()) ?? (isFramed() ? 0 : USUAL));

/** How much what stands on it keeps clear of it. It grows with the letters the person has in their phone. */
function airOf(): number {
	const line = document.createElement("div");
	line.style.cssText = `position: fixed; visibility: hidden; ${SMALL_LETTERS}`;
	line.textContent = "x";
	document.body.append(line);
	const { height } = line.getBoundingClientRect();
	line.remove();
	return CLEAR + Math.ceil(height) - OWN;
}

interface Touched {
	readonly x: number;
	readonly y: number;
	readonly t: number;
}

class Riding {
	readonly #root: HTMLElement;
	readonly #air = airOf();
	/** How high the page is without a keyboard. */
	#full = 0;
	/** How far what rides is up now, or on its way to: 0, it is down. */
	#up = 0;
	/** Whether nothing was known of the keyboard as it came: the page followed it by itself then. */
	#follows = false;
	#rides: readonly Animation[] = [];
	#told: ReturnType<typeof setTimeout> | undefined;
	#none: ReturnType<typeof setTimeout> | undefined;
	#touch: Touched | undefined;

	constructor(root: HTMLElement) {
		this.#root = root;
	}

	attach(): () => void {
		const heard = new AbortController();
		const { signal } = heard;
		const leave = keyboard().subscribe(this.#onTold);
		this.#root.addEventListener("focusin", this.#onFocus, { signal });
		this.#root.addEventListener("focusout", this.#onBlur, { signal });
		this.#root.addEventListener("touchstart", this.#onTouch, { signal, passive: true });
		this.#root.addEventListener("touchend", this.#onTap, { signal, passive: false });
		return () => {
			leave();
			heard.abort();
			clearTimeout(this.#told);
			clearTimeout(this.#none);
			this.#lay(0);
		};
	}

	/** Moves what rides from `from` to `to` pixels up. */
	#ride(from: number, to: number): void {
		for (const each of this.#rides) {
			each.cancel();
		}
		const frames = [from, to].map((up) => ({ transform: `translateY(${-up}px)` }));
		this.#rides = [...this.#root.querySelectorAll(RIDES)].map((each) =>
			each.animate(frames, { ...RISE, fill: to === 0 ? "none" : "forwards" }),
		);
	}
	/** Once what rides has arrived, `then`; not where it was sent elsewhere meanwhile. */
	#arrived(then: () => void): void {
		const rides = this.#rides;
		void Promise.all(rides.map((each) => each.finished)).then(
			() => (this.#rides === rides ? then() : undefined),
			() => undefined,
		);
	}

	/** Lays the page out for a keyboard of `height`; 0: for none. */
	#lay(height: number): void {
		const up = height === 0 ? 0 : height + this.#air;
		const from = this.#follows ? height : this.#up;
		this.#follows = false;
		this.#up = up;
		const { style } = this.#root;
		style.blockSize = height === 0 ? "" : `${this.#full - height}px`;
		style.setProperty("--air", `${this.#air}px`);
		this.#root.toggleAttribute("data-keyboard", height > 0);
		if (Math.abs(up - from) > SAME) {
			this.#ride(from - up, 0);
		} else {
			this.#ride(0, 0);
		}
	}

	readonly #onFocus = (event: FocusEvent): void => {
		if (!isWritten(event.composedPath()[0]) || this.#up > 0 || !matchMedia("(pointer: coarse)").matches) {
			return;
		}
		const { height } = keyboard();
		this.#full = this.#root.clientHeight + height;
		if (height > 0) {
			// It is up from somewhere else.
			this.#follows = true;
			this.#lay(height);
			return;
		}
		const expected = known();
		this.#follows = expected === 0;
		if (this.#follows) {
			return;
		}
		// It stays as large as it is until it is up: what the phone says on the way changes nothing.
		this.#root.style.blockSize = `${this.#full}px`;
		this.#root.toggleAttribute("data-keyboard", true);
		this.#up = expected + this.#air;
		this.#ride(0, this.#up);
		clearTimeout(this.#none);
		this.#none = setTimeout(() => {
			if (keyboard().height === 0) {
				// Until one is seen, none is expected.
				localStorage.setItem(keptAs(), "0");
				this.#fall();
			}
		}, NONE_MS);
	};

	readonly #onTold = (): void => {
		clearTimeout(this.#told);
		this.#told = setTimeout(() => {
			const { height } = keyboard();
			if (height > 0) {
				localStorage.setItem(keptAs(), String(height));
				if (writes() && this.#root.contains(document.activeElement)) {
					this.#arrived(() => this.#lay(height));
				}
			} else if (this.#up > 0) {
				this.#fall();
			}
		}, TOLD_MS);
	};

	/** It goes: what stood on it goes down with it. */
	#fall(): void {
		if (this.#up === 0) {
			return;
		}
		const from = this.#up;
		this.#up = 0;
		this.#root.toggleAttribute("data-keyboard", false);
		this.#root.style.blockSize = `${this.#full}px`;
		this.#ride(from, 0);
		this.#arrived(() => this.#root.style.removeProperty("block-size"));
	}

	readonly #onBlur = (): void => {
		// To another field: the keyboard stays.
		setTimeout(() => {
			if (!writes()) {
				clearTimeout(this.#none);
				this.#fall();
			}
		});
	};

	readonly #onTouch = ({ touches, timeStamp: t }: TouchEvent): void => {
		const [touch] = touches;
		this.#touch = touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, t } : undefined;
	};
	/**
	 * The first tap into the box begins the writing by ourselves: the phone would move the whole page to the field first. In the
	 * end of a touch, so that the keyboard comes. Once one writes, where the caret goes is the browser's.
	 */
	readonly #onTap = (event: TouchEvent): void => {
		const [touch] = event.changedTouches;
		const from = this.#touch;
		const { target } = event;
		if (!(from && touch && target instanceof Element) || target.closest("button, a, label") !== null) {
			return;
		}
		const box = target.closest(FIELD);
		const isTap =
			Math.hypot(touch.clientX - from.x, touch.clientY - from.y) <= TAP.px && event.timeStamp - from.t <= TAP.ms;
		// Where nothing is known of its keyboard, the phone does it its own way.
		if (box !== null && isTap && known() > 0 && !box.contains(document.activeElement)) {
			event.preventDefault();
			writeIn(box);
		}
	};
}

/** Has what is written in inside `root` stand on the keyboard. */
export function useRiding(root: RefObject<HTMLElement | null>): void {
	useEffect(() => (root.current === null ? undefined : new Riding(root.current).attach()), [root]);
}
