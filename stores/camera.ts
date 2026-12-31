// Where on the grid the view is, and how close.

import { useSyncExternalStore } from "react";
import { type Box, type Camera, type Placed, type Point, type ViewSize, viewOf, zoomedTo } from "../geometry.ts";
import { keyOf } from "../kept-key.ts";
import { Bell } from "./bell.ts";
import { foundAgain, type Left, leftAt } from "./framing.ts";
import { HALF } from "./levels.ts";
import { Signal } from "./signal.ts";
import { Unzoom } from "./unzoom.ts";

const still = () => globalThis.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** How much closer one step is. */
export const ZOOM_STEP = 1.25;

/** How long the view stands still before it rests. */
const REST = 130;
/** So long where a rest lays the cards out anew. */
const REST_LAID = 110;

/** How long a glide takes, and how softly it ends. */
const GLIDE = 320;
const EASE = 3;
/** What a finger throws goes on ever slower, by how much in a millisecond, from what speed on, and until which: as in Pi. */
const THROW = { slows: 0.996, from: 0.3, until: 0.05 };
/** How long after the last move where the view is gets written down. */
const SAVE = 250;

/** Where the view went, with what was there to see: written down once it rests, or as one leaves. */
interface Moved {
	readonly to: Camera;
	readonly size: ViewSize;
	readonly boxes: readonly Placed[];
}

/** Where the view is in the next picture, and where it is going; left out: no further. */
interface Way {
	readonly at: Camera;
	readonly to?: Camera;
}

/** Slower than this, in pixels of the screen in a millisecond, the eye takes in what comes while the view moves. */
const SLOW = 0.45;

/** The camera of the sector shown, kept per grid and sector on this device. */
export class CameraStore extends Signal {
	value: Camera = { x: 0, y: 0, zoom: 1 };
	size: ViewSize = { width: 0, height: 0 };
	/** Whether it is too far away for a card's text: decided once the view rests, so a zoom swaps nothing under way. */
	far = false;
	moving = false;
	/** Whether it moves so slowly that what comes into sight can be filled under way. A zoom never does. */
	isSlow = false;
	/** Whether it goes on by itself: on its way somewhere, or thrown. */
	isGoing = false;
	/** How close it was as it last rested. */
	rested = 1;
	/** Whether the cards are laid out as large as they are shown (`layOut`). */
	isLaid = false;
	/** Told as it has come to rest. */
	readonly rests = new Bell();
	/** Rung just before that, while nothing is written for it yet: asked then, the browser has nothing to work out first. */
	readonly settles = new Bell();
	#at = 0;
	/** How far away one is, as one moves; and where the view last rested. */
	readonly unzoom = new Unzoom();
	readonly resting = new Unzoom();
	#key = "";
	#frame = 0;
	#coasts = false;
	#moved: Moved | undefined;
	#saving: ReturnType<typeof setTimeout> | undefined;
	#rest: ReturnType<typeof setTimeout> | undefined;
	readonly #boxes: () => readonly Placed[];

	/** `boxes`: where every card of the sector shown is now. */
	constructor(boxes: () => readonly Placed[]) {
		super();
		this.#boxes = boxes;
	}

	/** Shows the view of `key`, the one shown when left out, as it was left; `false`: that would no longer do. */
	open(key = this.#key): boolean {
		// Where one went last in the sector one leaves is still to be written down.
		this.#save();
		this.#key = key;
		const left = stored(key);
		const again = left === undefined ? undefined : foundAgain(left, this.size, this.#boxes());
		if (again !== undefined) {
			this.jump(again);
		}
		return again !== undefined;
	}

	set(next: Camera): void {
		this.halt();
		this.#put(next);
	}

	/** Is there at once, at rest: a view opened, not one moved. */
	jump(to: Camera): void {
		this.set(to);
		clearTimeout(this.#rest);
		this.#settle();
	}

	panBy(dx: number, dy: number): void {
		const { x, y, zoom } = this.value;
		this.set({ x: x - dx / zoom, y: y - dy / zoom, zoom });
	}

	zoomBy(factor: number, at: Point = { x: this.size.width / 2, y: this.size.height / 2 }): void {
		this.set(zoomedTo(this.value, this.value.zoom * factor, at));
	}

	/**
	 * Whether the cards are laid out as large as they are shown, as on a phone, and not at the grid's size and made smaller:
	 * then nothing on them has to be drawn larger for being far away.
	 */
	layOut(isLaid: boolean): void {
		this.isLaid = isLaid;
		for (const each of [this.unzoom, this.resting]) {
			each.follow(isLaid ? 1 : this.value.zoom);
		}
	}

	/** Goes on by itself, picture by picture, to where `next` says, until that says nowhere or something else moves it. */
	go(next: (now: number) => Way | undefined): void {
		this.halt();
		this.isGoing = true;
		const step = (now: number) => {
			const way = next(now);
			if (way === undefined) {
				this.halt();
				return;
			}
			this.#put(way.at, way.to);
			this.#frame = requestAnimationFrame(step);
		};
		this.#frame = requestAnimationFrame(step);
	}

	/** Moves there smoothly, the softer the end the larger `ease`: a jump the eye can follow. */
	glide(to: Camera, ms = GLIDE, ease = EASE): void {
		if (still()) {
			this.set(to);
			return;
		}
		const from = this.value;
		const { width, height } = this.size;
		// The middle of the view and the zoom go evenly, so what is shown doesn't swing by.
		const middle = (camera: Camera) => ({
			x: camera.x + width / 2 / camera.zoom,
			y: camera.y + height / 2 / camera.zoom,
		});
		const [start, end] = [middle(from), middle(to)];
		const began = performance.now();
		let part = 0;
		this.go((now) => {
			if (part === 1) {
				return;
			}
			part = Math.min(1, Math.max(0, now - began) / ms);
			const eased = 1 - (1 - part) ** ease;
			const zoom = from.zoom * (to.zoom / from.zoom) ** eased;
			const at = {
				x: start.x + (end.x - start.x) * eased - width / 2 / zoom,
				y: start.y + (end.y - start.y) * eased - height / 2 / zoom,
				zoom,
			};
			return { at, to };
		});
	}

	/** Goes on by itself as it was thrown, `x` and `y` pixels in a millisecond, until it is slow or something else moves it. */
	coast({ x, y }: Point): void {
		this.halt();
		if (still() || Math.hypot(x, y) < THROW.from) {
			return;
		}
		let last = performance.now();
		let part = 1;
		this.go((now) => {
			const ms = Math.max(0, now - last);
			last = now;
			part *= THROW.slows ** ms;
			if (Math.hypot(x, y) * part < THROW.until) {
				return;
			}
			const { x: left, y: top, zoom } = this.value;
			return { at: { x: left - (x * part * ms) / zoom, y: top - (y * part * ms) / zoom, zoom } };
		});
		this.#coasts = true;
	}

	/** Stands still; whether it was going on by itself from a throw. */
	halt(): boolean {
		cancelAnimationFrame(this.#frame);
		const was = this.#coasts;
		this.#coasts = false;
		this.isGoing = false;
		return was;
	}

	resize(width: number, height: number): void {
		if (this.size.width === width && this.size.height === height) {
			return;
		}
		this.size = { width, height };
		this.tell();
	}

	/** What of the grid shows. */
	view(): Box {
		return viewOf(this.value, this.size);
	}

	stop(): void {
		this.halt();
		this.#save();
		clearTimeout(this.#rest);
	}

	#settle(): void {
		this.settles.ring();
		this.moving = false;
		this.isSlow = false;
		this.rested = this.value.zoom;
		if (!this.isLaid) {
			for (const each of [this.unzoom, this.resting]) {
				each.follow(this.value.zoom);
			}
		}
		const far = this.value.zoom < HALF;
		if (far !== this.far) {
			this.far = far;
			this.tell();
		}
		this.rests.ring();
	}

	/** How fast it goes there from where it is. */
	#paceTo({ x, y, zoom }: Camera): number {
		const now = performance.now();
		const ms = now - this.#at;
		this.#at = now;
		const { value } = this;
		return zoom === value.zoom
			? (Math.hypot(x - value.x, y - value.y) * zoom) / Math.max(1, ms)
			: Number.POSITIVE_INFINITY;
	}

	/** Is at `next` now, on its way to `to`. */
	#put(next: Camera, to = next): void {
		this.isSlow = this.#paceTo(next) < SLOW;
		this.value = next;
		this.moving = true;
		if (!this.isLaid) {
			this.unzoom.follow(next.zoom, true);
		}
		clearTimeout(this.#rest);
		this.#rest = setTimeout(() => this.#settle(), this.isLaid ? REST_LAID : REST);
		this.tell();
		clearTimeout(this.#saving);
		this.#moved = { to, size: this.size, boxes: this.#boxes() };
		this.#saving = setTimeout(() => this.#save(), SAVE);
	}

	#save(): void {
		clearTimeout(this.#saving);
		if (this.#moved === undefined) {
			return;
		}
		const { to, size, boxes } = this.#moved;
		this.#moved = undefined;
		try {
			localStorage.setItem(keyOf(`camera.${this.#key}`), JSON.stringify(leftAt(to, size, boxes)));
		} catch {
			// A full or closed storage only forgets where the view was.
		}
	}
}

/** The view of `key` as this device kept it. One of before 0.15 doesn't say what it showed: it is none. */
function stored(key: string): Left | undefined {
	try {
		const value = JSON.parse(localStorage.getItem(keyOf(`camera.${key}`)) ?? "null") as Left | null;
		return value !== null && [value.x, value.y, value.zoom, value.width].every(Number.isFinite) ? value : undefined;
	} catch {
		return undefined;
	}
}

export function useCamera<T>(store: CameraStore, pick: (store: CameraStore) => T): T {
	return useSyncExternalStore(store.subscribe, () => pick(store));
}
