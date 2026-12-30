// How much of the page shows while the keyboard is up, and what rides with it.
//
// The phone tells of its keyboard late: `visualViewport` changes once it is up, not as it begins to rise. A box that waits
// for that jumps. So the height it had last time is remembered, and what stands at the foot rises with it, by a transform
// alone; the page is laid out again once, when it has arrived. Down, it is the other way round.

import { useSyncExternalStore } from "react";
import { asked } from "./asked.ts";
import { form, noteBlur, noteFocus, noteTouch } from "./measure.ts";

/** As Pi has it (`transcript/keyboard.ts`): more than a browser's bars come and go by, less than any keyboard. */
const LEAST = 150;
/** The keyboard's own time and curve on an iPhone. */
const RISE = { duration: 250, easing: "cubic-bezier(0.38, 0.7, 0.125, 1)" } as const;
/** How long one waits for a keyboard that was expected: with keys of metal none comes. */
const NO_SHOW = 900;
/** So near what was expected, it is that. */
const SAME = 6;
/** How far a finger may move, and how long it may stay, and still have tapped. */
const TAP = { px: 10, ms: 400 } as const;

const FIELD = "input:not([type=checkbox], [type=radio]), textarea, [contenteditable=''], [contenteditable=true]";
/** What takes a tap for the field in it. */
const BOX = "[data-composer-field]";
/** A keyboard drawn by the page, for pictures and for a computer: `?keyboard=336`. */
const drawn = Number(asked.get("keyboard") ?? 0);

/** How high it is taken to be where none was seen yet: an iPhone's, with its line of words. */
const USUAL = 336;
/**
 * Pi is in a frame inside Radius's page, and there the phone tells nothing of its keyboard. For the box at the foot of a
 * conversation what it does by itself is right, though: it moves the whole page up as far as the keyboard covers it. So that
 * is left to the phone. What has a button at its foot keeps to the upper half while one writes in it (`#halve`): no phone's
 * keyboard reaches higher. All of that until a keyboard was told of in here after all.
 */
const isFramed = parent !== window;

const keptKey = () => `phone.keyboard.${form}.${innerWidth}`;
/** How high it was last; nothing where none has to be expected. */
const known = () => Number(localStorage.getItem(keptKey()) ?? (isFramed ? 0 : USUAL));
/** Whether there is nothing to go by, and the phone does it its own way. */
const isLeft = () => isFramed && drawn === 0 && known() === 0;
const isField = (target: EventTarget | null): target is HTMLElement =>
	target instanceof HTMLElement && target.matches(FIELD);
/** What sort of field it is, for what is noted. */
const kindOf = (target: Element) => (target.closest(BOX) ? "box" : isInSheet(target) ? "sheet" : "page");
const isInSheet = (target: Element) => target.closest("[data-sheet]") !== null;

class Room {
	#root: HTMLElement | undefined;
	readonly #listeners = new Set<() => void>();
	#width = 0;
	#full = 0;
	#rising: { readonly rides: readonly Animation[]; readonly to: number } | undefined;
	/** Until when the phone may still tell of a keyboard that is on its way down. */
	#falls = 0;
	#noShow: ReturnType<typeof setTimeout> | undefined;
	#touch: { readonly x: number; readonly y: number; readonly t: number } | undefined;
	/** How high the keyboard stands now, as the page is laid out for it. */
	keyboard = 0;
	height = 0;
	#top = 0;

	attach(root: HTMLElement): () => void {
		this.#root = root;
		const heard = new AbortController();
		const { signal } = heard;
		const measure = () => this.#measure();
		visualViewport?.addEventListener("resize", measure, { signal });
		visualViewport?.addEventListener("scroll", measure, { signal });
		addEventListener("resize", measure, { signal });
		document.addEventListener("focusin", this.#onFocus, { signal });
		document.addEventListener("focusout", this.#onBlur, { signal });
		root.addEventListener("touchstart", this.#onTouch, { signal, passive: true });
		root.addEventListener("touchend", this.#onTap, { signal, passive: false });
		// Two fingers never zoom the page: the map has them, and a page of its own that is left by them.
		document.addEventListener("gesturestart", (event) => event.preventDefault(), { signal, passive: false });
		this.#measure();
		return () => heard.abort();
	}
	subscribe = (told: () => void): (() => void) => {
		this.#listeners.add(told);
		return () => this.#listeners.delete(told);
	};

	#measure(): void {
		const view = visualViewport;
		if (view && Math.abs(view.scale - 1) > 0.01) {
			return;
		}
		const width = Math.round(view?.width ?? innerWidth);
		const height = Math.round(view?.height ?? innerHeight);
		if (width !== this.#width) {
			this.#width = width;
			this.#full = 0;
		}
		this.#full = Math.max(this.#full, height);
		const top = Math.round(view?.offsetTop ?? 0);
		const gone = this.#full - height;
		const keyboard = gone > LEAST ? gone : 0;
		const isWriting = isField(document.activeElement);
		if (isWriting && isInSheet(document.activeElement as Element)) {
			// A sheet makes its own room for the keyboard; what is under it stays as it is.
			return;
		}
		if (keyboard > 0 && !isWriting && performance.now() < this.#falls) {
			return;
		}
		if (keyboard > 0) {
			clearTimeout(this.#noShow);
			localStorage.setItem(keptKey(), String(keyboard));
		}
		if (this.#rising !== undefined && (keyboard === 0 || Math.abs(keyboard - this.#rising.to) <= SAME)) {
			// It is as high as it was expected: what rides with it arrives by itself.
			return;
		}
		if (drawn > 0 && isWriting) {
			this.#lay(this.#full - drawn, drawn, top);
		} else {
			this.#lay(height, keyboard, top);
		}
	}

	/** In the upper half, or in all of it again. */
	#halve(field: HTMLElement | undefined): void {
		const isHalf = field !== undefined && innerHeight > innerWidth;
		document.documentElement.style.setProperty("--covered", isHalf ? `${Math.ceil(innerHeight / 2)}px` : "0px");
		if (isHalf) {
			this.#show(field);
		}
	}
	/** Has a field in the middle of what scrolls be in sight, and with it what it answers to, where there is room for both. */
	#show(field: Element): void {
		const whole = field.closest<HTMLElement>("fieldset");
		const view = field.closest<HTMLElement>("[data-talk]");
		if (whole && view && whole.offsetHeight < view.clientHeight) {
			whole.scrollIntoView({ block: "start" });
		} else {
			field.scrollIntoView({ block: "nearest" });
		}
	}

	/** Lays the page out for that much room. */
	#lay(height: number, keyboard: number, top: number): void {
		/** Where the foot stands now, over the end of the screen. */
		const stood = this.#rising?.to ?? this.keyboard;
		for (const each of this.#rising?.rides ?? []) {
			each.cancel();
		}
		this.#rising = undefined;
		if (height === this.height && keyboard === this.keyboard && top === this.#top) {
			return;
		}
		[this.height, this.keyboard, this.#top] = [height, keyboard, top];
		const root = this.#root;
		if (root === undefined) {
			return;
		}
		root.style.setProperty("--room", `${height}px`);
		root.style.translate = top === 0 ? "" : `0 ${top}px`;
		root.toggleAttribute("data-keyboard", keyboard > 0);
		// Down, or the rest of the way where it was expected lower or higher than it is.
		if (stood > 0 && stood !== keyboard) {
			this.#ride(keyboard - stood, 0);
		}
		for (const told of this.#listeners) {
			told();
		}
		if (keyboard > 0) {
			this.#halve(undefined);
			if (document.activeElement?.closest(BOX) === null) {
				this.#show(document.activeElement);
			}
		}
	}
	#ride(from: number, to: number): Animation[] {
		return [...(this.#root?.querySelectorAll<HTMLElement>("section:not([inert]) [data-rides]") ?? [])].map((each) =>
			each.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], {
				...RISE,
				fill: to === 0 ? "none" : "forwards",
			}),
		);
	}

	readonly #onFocus = ({ target }: FocusEvent): void => {
		if (!isField(target)) {
			return;
		}
		const expected = drawn || (matchMedia("(pointer: coarse)").matches ? known() : 0);
		noteFocus(kindOf(target), target, { expected, up: this.keyboard });
		if (isLeft() && kindOf(target) !== "box") {
			this.#halve(target);
		}
		if (expected === 0 || this.keyboard > 0 || this.#rising !== undefined || isInSheet(target)) {
			return;
		}
		this.#root?.toggleAttribute("data-keyboard", true);
		const rides = this.#ride(0, -expected);
		const rising = { rides, to: expected };
		this.#rising = rising;
		const arrived = () => {
			if (this.#rising === rising) {
				this.#lay(this.#full - expected, expected, Math.round(visualViewport?.offsetTop ?? 0));
			}
		};
		if (rides[0] === undefined) {
			arrived();
		} else {
			rides[0].finished.then(arrived, () => undefined);
		}
		if (drawn === 0) {
			this.#noShow = setTimeout(() => {
				if (this.#full - Math.round(visualViewport?.height ?? innerHeight) < LEAST) {
					// Until one is seen, none is expected.
					localStorage.setItem(keptKey(), "0");
					this.#lay(this.#full, 0, 0);
				}
			}, NO_SHOW);
		}
	};
	readonly #onBlur = ({ target }: FocusEvent): void => {
		// To another field: the keyboard stays.
		setTimeout(() => {
			if (isField(target) && !isField(document.activeElement)) {
				noteBlur(kindOf(target));
				this.#halve(undefined);
			}
			if (!isField(document.activeElement) && (this.keyboard > 0 || this.#rising !== undefined)) {
				clearTimeout(this.#noShow);
				this.#falls = performance.now() + 700;
				this.#lay(this.#full, 0, 0);
			}
		});
	};

	readonly #onTouch = ({ touches, timeStamp: t }: TouchEvent): void => {
		const [touch] = touches;
		if (touch) {
			noteTouch(touch);
		}
		this.#touch = touches.length === 1 && touch ? { x: touch.clientX, y: touch.clientY, t } : undefined;
	};
	/**
	 * A tap begins the writing by ourselves: the browser would move the whole page to the field first, and the conversation out
	 * of sight. In the end of a touch, so that the keyboard comes. Once one writes, where the caret goes is the browser's.
	 */
	readonly #onTap = (event: TouchEvent): void => {
		const [touch] = event.changedTouches;
		const from = this.#touch;
		if (!(from && touch && event.target instanceof Element) || event.target.closest("button, a, label") !== null) {
			return;
		}
		const field =
			event.target.closest<HTMLElement>(FIELD) ?? event.target.closest(BOX)?.querySelector<HTMLElement>(FIELD);
		const isTap =
			Math.hypot(touch.clientX - from.x, touch.clientY - from.y) <= TAP.px && event.timeStamp - from.t <= TAP.ms;
		if (!(field && isTap) || document.activeElement === field) {
			return;
		}
		if (isLeft() && kindOf(field) === "box") {
			return;
		}
		event.preventDefault();
		writeIn(field);
	};
}

export const room = new Room();
export const useKeyboard = (): number => useSyncExternalStore(room.subscribe, () => room.keyboard);
export const drawnKeyboard = drawn;

/** Gives `field` the focus without the browser moving the page to it, the caret at its end. */
export function writeIn(field: HTMLElement): void {
	field.focus({ preventScroll: true });
	if (field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement) {
		field.setSelectionRange(field.value.length, field.value.length);
		return;
	}
	const range = document.createRange();
	range.selectNodeContents(field);
	range.collapse(false);
	const selection = getSelection();
	selection?.removeAllRanges();
	selection?.addRange(range);
}
