// How much of the page shows while the keyboard is up, and what rides with it.
//
// The phone tells of its keyboard late: `visualViewport` changes once it is up, not as it begins to rise. A box that waits
// for that jumps. So the height it had last time is remembered, and what stands at the foot rises with it, by a transform
// alone; the page is laid out again once, when it has arrived. Down, it is the other way round.
//
// Brave on an iPhone tells a page in a frame in some twenty steps, over half a second (30 December 2026). The first time they
// are followed. From then on it rises by itself, and only where they end counts: laid out for each of them, the box would dip
// behind the keyboard again on its way.
//
// Safari on an iPhone (27.3) does it all by itself, in a page of its own: it makes that as low as it has to be at once, and has
// it come up with the keyboard. There nothing is moved by us. Only it scrolls the page then, by as much as its own bar over the
// keyboard is high, and that is put back.

import { useSyncExternalStore } from "react";
import { asked } from "./asked.ts";
import { form, noteBlur, noteFocus, noteTouch } from "./measure.ts";

/** As Pi has it (`transcript/keyboard.ts`): more than a browser's bars come and go by, less than any keyboard. */
const LEAST = 150;
/** The keyboard's own time and curve on an iPhone. */
const RISE = { duration: 250, easing: "cubic-bezier(0.38, 0.7, 0.125, 1)" } as const;
/** How long one waits for a keyboard that was expected: with keys of metal none comes. */
const NO_SHOW = 900;
/** How long the phone tells nothing new before that is where the keyboard stands. */
const SETTLES = 120;
/** So long one waits in a frame for a word about the keyboard. After that none will come. */
const UNTOLD = 350;
/** What stands on the keyboard keeps clear of it by so much, and by a line of the phone's own small letters. */
const AIR = 8;
/** What the box keeps from the end of the screen without a keyboard. */
const REST = 10;
/** How far a finger may move, and how long it may stay, and still have tapped. */
const TAP = { px: 10, ms: 400 } as const;

const FIELD = "input:not([type=checkbox], [type=radio]), textarea, [contenteditable=''], [contenteditable=true]";
/** What takes a tap for the field in it. */
const BOX = "[data-composer-field]";
/** A keyboard drawn by the page, for pictures and for a computer: `?keyboard=336`. */
const drawn = Number(asked.get("keyboard") ?? 0);

/** Kept in place of a height: this phone moves the page by itself. */
const MOVES = -1;
/**
 * Pi is in a frame inside Radius's page. Brave tells it of the keyboard there, Safari doesn't. Where nothing is told, what the
 * phone does by itself is right for the box at the foot of a conversation: it moves the whole page up as far as the keyboard
 * covers it. What has a button at its foot keeps to the upper half then while one writes in it (`#halve`): no phone's keyboard
 * reaches higher.
 */
const isFramed = parent !== window;

const keptKey = () => `phone.keyboard.${form}.${innerWidth}`;
/** How high it was last; nothing where none has to be expected, or none was seen yet. */
const known = () => Number(localStorage.getItem(keptKey()) ?? 0);
/** Whether it is the phone's: it moves the page by itself, or there is nothing yet to go by. */
const isLeft = () => drawn === 0 && known() <= 0;
const isField = (target: EventTarget | null): target is HTMLElement =>
	target instanceof HTMLElement && target.matches(FIELD);
/** What sort of field it is, for what is noted. */
const kindOf = (target: Element) => (target.closest(BOX) ? "box" : isInSheet(target) ? "sheet" : "page");
const isInSheet = (target: Element) => target.closest("[data-sheet]") !== null;
/** How high over the end of the screen the box ends, over a keyboard that high. */
const footOf = (keyboard: number, air: number) => (keyboard > 0 ? keyboard + air : REST);

class Room {
	#root: HTMLElement | undefined;
	readonly #listeners = new Set<() => void>();
	#width = 0;
	#full = 0;
	/** It rises by itself to where the keyboard was last time, or stands there and waits for the phone to say so. */
	#rise: { readonly to: number; rides: readonly Animation[] } | undefined;
	#settles: ReturnType<typeof setTimeout> | undefined;
	#untold: ReturnType<typeof setTimeout> | undefined;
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
		addEventListener("scroll", this.#onScroll, { signal });
		document.addEventListener("focusin", this.#onFocus, { signal });
		document.addEventListener("focusout", this.#onBlur, { signal });
		root.addEventListener("touchstart", this.#onTouch, { signal, passive: true });
		root.addEventListener("touchend", this.#onTap, { signal, passive: false });
		// Two fingers never zoom the page: the map has them, and a page of its own that is left by them.
		document.addEventListener("gesturestart", (event) => event.preventDefault(), { signal, passive: false });
		this.#line();
		this.#measure();
		return () => heard.abort();
	}
	/**
	 * How high a line of the phone's own small letters is, as large as the person has them. With its address bar at the bottom,
	 * Brave floats one with the address over the page, right above the keyboard, and tells nobody of it.
	 */
	#line(): void {
		const probe = document.createElement("span");
		probe.style.cssText = "position:fixed;visibility:hidden;font:-apple-system-caption1";
		probe.textContent = "x";
		document.body.append(probe);
		this.line = Math.ceil(probe.getBoundingClientRect().height);
		probe.remove();
		document.documentElement.style.setProperty("--air", `${this.#air}px`);
	}
	line = 16;
	/** More air than that, where the person has said that it takes more (`check.tsx`). */
	#more = Number(localStorage.getItem("phone.air") ?? 0);
	get #air(): number {
		return AIR + this.line + this.#more;
	}
	airMore(more: number): void {
		this.#more = more;
		localStorage.setItem("phone.air", String(more));
		this.#line();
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
		const isWriting = isField(document.activeElement);
		// Only who writes has a keyboard. A tab that Brave loads behind another one is told of the whole screen first, and of what
		// is left for it once it is shown: that is less by 221, and no keyboard.
		const isFalling = performance.now() < this.#falls;
		this.#full = isWriting || isFalling ? Math.max(this.#full, height) : height;
		const top = Math.round(view?.offsetTop ?? 0);
		const gone = this.#full - height;
		const keyboard = gone > LEAST ? gone : 0;
		if (keyboard > 0) {
			clearTimeout(this.#noShow);
			clearTimeout(this.#untold);
			this.#halve(undefined);
		}
		if (isWriting && isInSheet(document.activeElement as Element)) {
			// A sheet ends at the keyboard by itself; what is under it stays as it is.
			this.#mark(keyboard > 0);
			clearTimeout(this.#settles);
			this.#settles = setTimeout(() => document.activeElement?.scrollIntoView({ block: "nearest" }), SETTLES);
			return;
		}
		if (keyboard > 0 && !isWriting) {
			return;
		}
		clearTimeout(this.#settles);
		this.#settles = setTimeout(() => this.#settle(height, keyboard, top), SETTLES);
		if (this.#rise !== undefined) {
			return;
		}
		if (drawn > 0 && isWriting) {
			this.#lay(this.#full - drawn, drawn, top);
		} else {
			this.#lay(height, keyboard, top);
		}
	}
	/** The page itself never scrolls. A phone that has made it lower and moves it all the same does the rest by itself, too. */
	readonly #onScroll = (): void => {
		if (scrollY !== 0 && this.#full - document.documentElement.clientHeight > LEAST) {
			scrollTo(0, 0);
			localStorage.setItem(keptKey(), String(MOVES));
		}
	};
	/** Nothing new came: there it stands. */
	#settle(height: number, keyboard: number, top: number): void {
		if (keyboard === 0 || known() === MOVES) {
			return;
		}
		localStorage.setItem(keptKey(), String(keyboard));
		if (this.#rise !== undefined && drawn === 0) {
			this.#lay(height, keyboard, top, true);
		}
	}
	/** Whether a keyboard is up, for all that stands on it, sheets too. */
	#mark(isUp: boolean): void {
		document.documentElement.toggleAttribute("data-keyboard", isUp);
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

	/** Lays the page out for that much room; `isSmooth`: what stands at the foot goes there from where it was. */
	#lay(height: number, keyboard: number, top: number, isSmooth = false): void {
		/** Where the foot stands now, over the end of the screen. */
		const stood = footOf(this.#rise?.to ?? this.keyboard, this.#air);
		for (const each of this.#rise?.rides ?? []) {
			each.cancel();
		}
		this.#rise = undefined;
		if (height === this.height && keyboard === this.keyboard && top === this.#top) {
			return;
		}
		[this.height, this.keyboard, this.#top] = [height, keyboard, top];
		const root = this.#root;
		if (root === undefined) {
			return;
		}
		// Without a keyboard, and where the phone does it, the page is as high as that has it.
		if (keyboard === 0 || known() === MOVES) {
			root.style.removeProperty("--room");
		} else {
			root.style.setProperty("--room", `${height}px`);
		}
		root.style.translate = top === 0 ? "" : `0 ${top}px`;
		this.#mark(keyboard > 0);
		const stands = footOf(keyboard, this.#air);
		if (isSmooth && stood !== stands) {
			this.#ride(stands - stood, 0);
		}
		for (const told of this.#listeners) {
			told();
		}
		if (keyboard > 0 && document.activeElement?.closest(BOX) === null) {
			this.#show(document.activeElement);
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
		const expected = drawn || (matchMedia("(pointer: coarse)").matches ? Math.max(0, known()) : 0);
		noteFocus(kindOf(target), target, { expected, up: this.keyboard, line: this.line });
		if (isFramed && isLeft() && kindOf(target) !== "box") {
			clearTimeout(this.#untold);
			this.#untold = setTimeout(() => this.#halve(target), UNTOLD);
		}
		if (expected === 0 || this.keyboard > 0 || this.#rise !== undefined || isInSheet(target)) {
			return;
		}
		// It stays as high as it is while it rises by us, whatever the phone makes of the page on the way.
		this.#root?.style.setProperty("--room", `${this.#full}px`);
		const rides = this.#ride(0, footOf(0, this.#air) - footOf(expected, this.#air));
		const rise = { rides, to: expected };
		this.#rise = rise;
		const arrived = () => {
			if (this.#rise === rise) {
				// The page is laid out for it, and what the phone still tells of the way there is waited out.
				this.#lay(this.#full - expected, expected, Math.round(visualViewport?.offsetTop ?? 0));
				this.#rise = drawn > 0 ? undefined : { rides: [], to: expected };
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
					this.#lay(this.#full, 0, 0, true);
				}
			}, NO_SHOW);
		}
	};
	readonly #onBlur = ({ target }: FocusEvent): void => {
		// To another field: the keyboard stays.
		setTimeout(() => {
			if (isField(target) && !isField(document.activeElement)) {
				noteBlur(kindOf(target));
				clearTimeout(this.#untold);
				this.#halve(undefined);
				this.#mark(false);
			}
			if (!isField(document.activeElement) && (this.keyboard > 0 || this.#rise !== undefined)) {
				clearTimeout(this.#noShow);
				clearTimeout(this.#settles);
				this.#falls = performance.now() + 700;
				if (known() !== MOVES) {
					this.#lay(this.#full, 0, 0, true);
				}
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
		if (isLeft() && (kindOf(field) === "box" || !isFramed)) {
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
