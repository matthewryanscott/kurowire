// The map under the fingers. One finger moves it, two zoom it, a tap opens a card, holding lifts one. Everything that moves
// is one transform on one layer, set as the finger moves: nothing is rendered for it.
//
// The cards are laid out as large as they are shown, not at the grid's own size and then made smaller: a layer of the grid's
// size would be painted with fifteen times the pixels the screen has, from afar. So a move is a shift and nothing else. While
// two fingers zoom, the layer is stretched, letters and all, and nothing else happens; as they rest it is laid out anew, and
// the letters are sharp and as large as ever. What comes near on the way is an empty box in its colours; what is in it comes
// when the map rests, or goes slowly enough to be read.

import { did } from "./hints.tsx";
import { pictures } from "./measure.ts";
import type { Box } from "./world.ts";

export interface Camera {
	/** The grid's point at the upper left of the screen, and how large it is shown. */
	readonly x: number;
	readonly y: number;
	readonly z: number;
}
export interface Point {
	readonly x: number;
	readonly y: number;
}
export interface Joining {
	/** Says it: "Group with Roadmap". */
	readonly words: string;
	/** Whether the card stands where it was afterwards: it is given to the other, not put into it. */
	readonly stays?: true;
}
export interface Told {
	/** A tap on a card. */
	readonly open: (id: string) => void;
	/** Held and let go of where it was: its menu. On bare ground: what can be put there. */
	readonly menu: (id: string | undefined, at: Point) => void;
	readonly place: (id: string, box: Box) => void;
	/** What would come of laying card `id` on card `over`; `undefined`: nothing, it only lies there. */
	readonly joins: (id: string, over: string) => Joining | undefined;
	/** It was laid on it. */
	readonly join: (id: string, over: string) => void;
	/** Which cards are near, which of them say what they have to say, and how large they are laid out. */
	readonly shows: (near: readonly string[], filled: ReadonlySet<string>, z: number) => void;
}

/** Below this size a card is seen among others, and not by itself. */
const FAR = 0.6;
/** So far out one comes at the least; as far as it takes to see all of it where there is more. */
const LEAST = 0.08;
/** Narrower than this on the screen, no finger hits a card: a tap goes near it then. */
const HIT = 46;
const MOST = 1.6;
/** How wide a card is on the grid. */
const CARD = 420;
/** What is left free beside a card that fills the width, in pixels. */
const BESIDE = 8;
/** From afar three stand beside each other. */
const ABREAST = 3;
const PITCH = 520;

/** How long a finger rests on a card before that gives way under it: not where it only begins to move the map. */
const GIVES = 60;
/** How far a finger goes, in pixels, before it moves something; how long it stays to hold; how soon a second tap follows. */
const SLACK = 8;
const HOLD = 420;
/** So much of the smaller of two one has to cover for them to be joined, as on the desk (`grid/joining.ts`). */
const COVERS = 0.4;
/**
 * So near an edge of the screen, in pixels, a card one holds takes the map along; so fast at the most, in pixels for a
 * millisecond; and so long it takes until it does.
 */
const BRINK = { px: 44, speed: 0.6, ms: 400 };
/** How far the words stand from the card they are about, and from the screen's edge. */
const OFF = { card: 24, edge: 8 };
const TWICE = 300;
const NEAR = 32;
/** What is left of a throw's speed after a millisecond. */
const FRICTION = 0.9965;
/** Beyond its end the map follows so much of the finger. */
const TOUGH = 0.35;
/** At reading size the map stops at a card that is this near the middle. */
const MAGNET = 90;
const GLIDE = 300;
/** How long nothing moves before the map rests, fingers on it or not. */
const RESTS = 110;
/** So slowly it goes that one could read, in pixels for a millisecond. Then so many cards are filled in every second picture. */
const SLOW = 0.45;
const AT_ONCE = 3;
const FILLS = 30;
/** How far around the screen a card is near, and how far it is filled, in screens. */
const AROUND = 1;
const FILLED = 0.35;
/** `movement.navigation` of Elanor: `ease-out-quart`. */
const eased = (part: number) => 1 - (1 - part) ** 4;

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const middle = (a: Point, b: Point): Point => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const apart = (a: Point, b: Point) => Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));

interface Finger extends Point {
	readonly id: number;
}
interface Over {
	readonly id: string;
	readonly joining: Joining;
}
type Doing =
	| {
			readonly kind: "press";
			readonly from: Point;
			readonly at: number;
			readonly on: string | undefined;
			readonly slides: boolean;
	  }
	| { readonly kind: "pan"; last: Point }
	| { readonly kind: "slide"; readonly from: Point; readonly camera: Camera }
	| { readonly kind: "pinch"; readonly from: readonly [Point, Point]; readonly camera: Camera }
	| {
			readonly kind: "lift";
			readonly id: string;
			readonly from: Point;
			/** Where it stood, and where in it the finger is. */
			readonly box: Box;
			readonly grip: Point;
			moved: boolean;
			at: Point;
			/** What it lies on: let go now, the two are joined. */
			over: Over | undefined;
	  }
	| { readonly kind: "none" };

type Lift = Extract<Doing, { kind: "lift" }>;

export class Stage {
	camera: Camera = { x: 0, y: 0, z: 0.26 };
	size = { w: 390, h: 640 };
	readonly boxes = new Map<string, Box>();
	#element: HTMLElement | undefined;
	#world: HTMLElement | undefined;
	#ground: HTMLElement | undefined;
	#words: HTMLElement | undefined;
	#told: Told | undefined;
	readonly #fingers: Finger[] = [];
	#doing: Doing = { kind: "none" };
	#hold: ReturnType<typeof setTimeout> | undefined;
	#press: ReturnType<typeof setTimeout> | undefined;
	#tapped: (Point & { readonly t: number }) | undefined;
	#trail: { x: number; y: number; t: number }[] = [];
	#frame = 0;
	#rest: ReturnType<typeof setTimeout> | undefined;
	#counts: ReturnType<typeof pictures> | undefined;
	#looked: Camera = { x: 0, y: 0, z: 0 };
	/** The size the cards are laid out for. */
	#laid = 0.26;
	#seen = "";

	attach(
		[element, world, ground, words]: readonly [HTMLElement, HTMLElement, HTMLElement, HTMLElement],
		told: Told,
	): () => void {
		[this.#element, this.#world, this.#ground, this.#words] = [element, world, ground, words];
		this.#told = told;
		const heard = new AbortController();
		const { signal } = heard;
		element.addEventListener("pointerdown", this.#down, { signal });
		element.addEventListener("pointermove", this.#move, { signal });
		element.addEventListener("pointerup", this.#up, { signal });
		element.addEventListener("pointercancel", this.#cancel, { signal });
		element.addEventListener("wheel", this.#wheel, { signal, passive: false });
		// iOS zooms the page by two fingers whatever the page says of it, unless these are taken.
		for (const kind of ["gesturestart", "gesturechange"]) {
			element.addEventListener(kind, (event) => event.preventDefault(), { signal, passive: false });
		}
		element.addEventListener("contextmenu", (event) => event.preventDefault(), { signal });
		// What a tap opened lies under the finger by now: the click that follows would press something in it.
		element.addEventListener("touchend", (event) => event.cancelable && !isSolid(event) && event.preventDefault(), {
			signal,
			passive: false,
		});
		const sized = new ResizeObserver(() => {
			const { clientWidth: w, clientHeight: h } = element;
			if (w === 0 || (w === this.size.w && h === this.size.h)) {
				return;
			}
			this.size = { w, h };
			this.#look(Number.POSITIVE_INFINITY);
		});
		sized.observe(element);
		this.size = { w: element.clientWidth, h: element.clientHeight };
		return () => {
			heard.abort();
			sized.disconnect();
			cancelAnimationFrame(this.#frame);
		};
	}

	/** The size at which one card fills the width. */
	get reading(): number {
		return Math.min(1, (this.size.w - 2 * BESIDE) / CARD);
	}
	/** The size at which three stand beside each other; on a wide screen more do. */
	get abreast(): number {
		const many = Math.max(ABREAST, Math.round(this.size.w / 150));
		return this.size.w / (many * PITCH - (PITCH - CARD) + 60);
	}
	get #bounds(): Box | undefined {
		const all = [...this.boxes.values()];
		if (all.length === 0) {
			return undefined;
		}
		const x = Math.min(...all.map((box) => box.x));
		const y = Math.min(...all.map((box) => box.y));
		return {
			x,
			y,
			w: Math.max(...all.map((box) => box.x + box.w)) - x,
			h: Math.max(...all.map((box) => box.y + box.h)) - y,
		};
	}

	/** Another sector's cards. */
	fill(boxes: Iterable<readonly [string, Box]>): void {
		this.boxes.clear();
		for (const [id, box] of boxes) {
			this.boxes.set(id, box);
		}
		this.#look(Number.POSITIVE_INFINITY);
	}

	/** Cards that go, and come, while it is looked at. */
	change(gone: readonly string[], come: readonly (readonly [string, Box])[]): void {
		for (const id of gone) {
			this.boxes.delete(id);
		}
		for (const [id, box] of come) {
			this.boxes.set(id, box);
		}
		this.#look(Number.POSITIVE_INFINITY);
	}
	/** Card `id` has only just come to be: it settles. */
	settles(id: string): void {
		if (!still()) {
			this.#cardOf(id)?.animate([{ scale: 1.1 }, { scale: 1 }], { duration: 260, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
		}
	}

	// ---- Where it is

	set(camera: Camera): void {
		this.camera = camera;
		this.#paint();
	}
	#paint(): void {
		const { x, y, z } = this.camera;
		const stretched = z / this.#laid;
		if (this.#world && this.#ground) {
			const grown = Math.abs(stretched - 1) < 0.0005 ? "" : ` scale(${stretched})`;
			this.#world.style.transform = `translate3d(${-x * z}px, ${-y * z}px, 0)${grown}`;
			// The ground is a sheet larger than the screen, shifted by less than a square: it isn't painted anew either. Its squares
			// double as they get too fine, so it is never stretched by more than two.
			const square = this.#square(z);
			const shift = (value: number) => -((((value * z) % square) + square) % square);
			const drawn = this.#square(this.#laid);
			this.#ground.style.transform = `translate3d(${shift(x)}px, ${shift(y)}px, 0)${square === drawn ? "" : ` scale(${square / drawn})`}`;
		}
		if (this.#doing.kind === "lift" && this.#doing.over !== undefined) {
			this.#label(this.#doing.over.id);
		}
		const now = performance.now();
		const { at, camera } = this.#painted;
		const speed = Math.hypot((x - camera.x) * z, (y - camera.y) * z) / Math.max(1, now - at);
		this.#painted = { at: now, camera: this.camera };
		const isSlow = z === this.#laid && speed < SLOW && now - this.#filledAt > FILLS;
		this.#look(isSlow ? AT_ONCE : 0);
		clearTimeout(this.#rest);
		this.#rest = setTimeout(() => this.#rests(), RESTS);
	}
	/** When it was painted last, and where it was then. */
	#painted: { readonly at: number; readonly camera: Camera } = { at: 0, camera: this.camera };
	#filledAt = 0;
	/** Lays the cards out for the size they have now. */
	#lay(): void {
		const { z } = this.camera;
		this.#laid = z;
		this.#world?.style.setProperty("--z", String(z));
		const square = this.#square(z);
		this.#ground?.style.setProperty("background-size", `${square}px ${square}px`);
	}
	/** A square of the ground on the screen, never finer than one can see. */
	#square(z: number): number {
		let square = 20 * z;
		while (square < 16) {
			square *= 2;
		}
		return square;
	}
	#rests(): void {
		clearTimeout(this.#rest);
		if (this.#laid !== this.camera.z) {
			this.#lay();
			this.#paint();
			clearTimeout(this.#rest);
		}
		if (this.#fingers.length === 0) {
			this.#counts?.();
			this.#counts = undefined;
		}
		this.#look(Number.POSITIVE_INFINITY);
	}
	/** Finds out which cards are near, and has at most `fills` more of them say what they have to say. */
	#look(fills: number): void {
		const { x, y, z } = this.camera;
		const { w, h } = this.size;
		const moved = Math.max(Math.abs(x - this.#looked.x) * z, Math.abs(y - this.#looked.y) * z);
		// Half a screen further, or as much further out: what comes in there has to be there by then.
		const isFurther = moved > Math.min(w, h) * 0.5 || this.#looked.z / z > 1.3;
		if (fills === 0 && !isFurther) {
			return;
		}
		if (isFurther || fills > AT_ONCE) {
			this.#looked = this.camera;
		}
		const held = this.#inHand;
		const within = (part: number): string[] => {
			const [mx, my] = [(w / z) * part, (h / z) * part];
			const ids: string[] = [];
			for (const [id, box] of this.boxes) {
				// What one holds is there wherever the map goes with it.
				if (id === held) {
					ids.push(id);
				} else if (box.x < x + w / z + mx && box.x + box.w > x - mx && box.y < y + h / z + my && box.y + box.h > y - my) {
					ids.push(id);
				}
			}
			return ids;
		};
		if (isFurther || fills > AT_ONCE) {
			this.#near = within(AROUND);
		}
		if (fills > 0) {
			// From the middle outwards.
			const middle = { x: x + w / z / 2, y: y + h / z / 2 };
			const far = (id: string) => {
				const box = this.boxes.get(id);
				return box === undefined ? 0 : apart(middle, { x: box.x + box.w / 2, y: box.y + box.h / 2 });
			};
			const wanted = within(FILLED);
			const missing = wanted.filter((id) => !this.#filled.has(id)).toSorted((a, b) => far(a) - far(b));
			this.#filled = new Set([...wanted.filter((id) => this.#filled.has(id)), ...missing.slice(0, fills)]);
			this.#filledAt = performance.now();
			// What a card says goes by its size at rest: nothing changes in it under the fingers.
			this.#says = z;
		}
		const seen = `${this.#says} ${this.#near.join()} ${[...this.#filled].join()}`;
		if (seen !== this.#seen) {
			this.#seen = seen;
			this.#told?.shows(this.#near, this.#filled, this.#says);
		}
	}
	#near: readonly string[] = [];
	#filled: ReadonlySet<string> = new Set();
	#says = 0.26;

	/** Goes there smoothly: the middle of the screen and the size go evenly. */
	glide(to: Camera, ms = GLIDE): void {
		cancelAnimationFrame(this.#frame);
		if (still()) {
			this.set(to);
			return;
		}
		const from = this.camera;
		const { w, h } = this.size;
		const centre = ({ x, y, z }: Camera) => ({ x: x + w / 2 / z, y: y + h / 2 / z });
		const [a, b] = [centre(from), centre(to)];
		const began = performance.now();
		this.#isRolling = true;
		const step = (now: number) => {
			const part = Math.min(1, Math.max(0, now - began) / ms);
			const at = eased(part);
			const z = from.z * (to.z / from.z) ** at;
			this.set({ x: a.x + (b.x - a.x) * at - w / 2 / z, y: a.y + (b.y - a.y) * at - h / 2 / z, z });
			if (part < 1) {
				this.#frame = requestAnimationFrame(step);
			} else {
				this.#isRolling = false;
			}
		};
		this.#frame = requestAnimationFrame(step);
	}
	#around(at: Point, z: number): Camera {
		return { x: at.x - this.size.w / 2 / z, y: at.y - this.size.h / 2 / z, z };
	}
	/** All of it. */
	get all(): Camera {
		const bounds = this.#bounds;
		if (bounds === undefined) {
			return this.camera;
		}
		const z = Math.min(this.reading, (this.size.w - 24) / bounds.w, (this.size.h - 100) / bounds.h);
		return this.#around({ x: bounds.x + bounds.w / 2, y: bounds.y + bounds.h / 2 + 20 / z }, z);
	}
	get #least(): number {
		return Math.min(LEAST, this.all.z);
	}
	/** Card `id`, as large as `z`, in the middle, but never more bare ground beside the cards than there has to be. */
	at(id: string, z: number): Camera {
		const [box, bounds] = [this.boxes.get(id), this.#bounds];
		if (box === undefined || bounds === undefined) {
			return this.all;
		}
		const camera = this.#around({ x: box.x + box.w / 2, y: box.y + box.h / 2 }, z);
		const keep = (value: number, from: number, long: number, view: number, edge: number) =>
			long * z + 2 * edge <= view
				? from + long / 2 - view / 2 / z
				: Math.min(Math.max(value, from - edge / z), from + long + edge / z - view / z);
		if (z >= FAR) {
			return camera;
		}
		return {
			x: keep(camera.x, bounds.x, bounds.w, this.size.w, 12),
			y: keep(camera.y, bounds.y, bounds.h, this.size.h - 60, 16),
			z,
		};
	}
	/** Where one begins: three beside each other, with `id` in sight; fewer cards are shown larger. */
	begin(id: string): void {
		this.set(this.at(id, Math.min(this.reading, Math.max(this.abreast, this.all.z))));
		this.#rests();
	}
	/** Where card `id` is on the screen. */
	rect(id: string): DOMRectReadOnly | undefined {
		const box = this.boxes.get(id);
		const { x, y, z } = this.camera;
		return box && new DOMRectReadOnly((box.x - x) * z, (box.y - y) * z, box.w * z, box.h * z);
	}
	/** Has card `id` be in sight, at once: what one comes back to. */
	bring(id: string): void {
		const rect = this.rect(id);
		if (rect === undefined) {
			return;
		}
		const { w, h } = this.size;
		if (rect.left < 0 || rect.top < 0 || rect.right > w || rect.bottom > h) {
			this.set(this.at(id, this.camera.z));
			this.#rests();
		}
	}

	// ---- What the fingers do

	#pointOf({ clientX, clientY }: PointerEvent): Point {
		const { left, top } = this.#element?.getBoundingClientRect() ?? { left: 0, top: 0 };
		return { x: clientX - left, y: clientY - top };
	}
	#pointAt({ x, y }: Point): Point {
		return { x: this.camera.x + x / this.camera.z, y: this.camera.y + y / this.camera.z };
	}
	readonly #down = (event: PointerEvent): void => {
		if (event.button !== 0 || isSolid(event)) {
			return;
		}
		const at = this.#pointOf(event);
		if (event.isPrimary) {
			this.#fingers.length = 0;
		}
		const wasGoing = this.#isRolling && this.#fingers.length === 0;
		this.#isRolling = false;
		this.#fingers.push({ id: event.pointerId, ...at });
		this.#capture(event.pointerId);
		cancelAnimationFrame(this.#frame);
		this.#unpress();
		if (this.#fingers.length === 2) {
			this.#letDown();
			const [a, b] = this.#fingers as [Finger, Finger];
			this.#doing = { kind: "pinch", from: [a, b], camera: this.camera };
			did("move");
			this.#counts ??= pictures("pinch");
			return;
		}
		if (this.#fingers.length > 2) {
			return;
		}
		const on = (event.target as Element).closest<HTMLElement>("[data-card]")?.dataset.card;
		const tapped = this.#tapped;
		const slides = tapped !== undefined && event.timeStamp - tapped.t < TWICE && apart(tapped, at) < NEAR && !on;
		this.#trail = [{ ...at, t: event.timeStamp }];
		if (wasGoing) {
			// A finger on a map that still rolls stops it, and opens nothing.
			this.#doing = { kind: "pan", last: at };
			this.#counts ??= pictures("pan");
			return;
		}
		this.#doing = { kind: "press", from: at, at: event.timeStamp, on, slides };
		if (!slides) {
			this.#hold = setTimeout(() => this.#held(at, on), HOLD);
		}
		if (on !== undefined) {
			this.#press = setTimeout(() => this.#cardOf(on)?.toggleAttribute("data-pressed", true), GIVES);
		}
	};
	/** The finger is the map's wherever it goes. One that is lifted by now can't be held any more. */
	#capture(finger: number): void {
		try {
			this.#element?.setPointerCapture(finger);
		} catch {
			// What it began ends with its own `pointerup`.
		}
	}
	#unpress(): void {
		clearTimeout(this.#hold);
		clearTimeout(this.#press);
		this.#world?.querySelector("[data-pressed]")?.removeAttribute("data-pressed");
	}
	#held(at: Point, on: string | undefined): void {
		this.#unpress();
		const box = on === undefined ? undefined : this.boxes.get(on);
		if (on === undefined || box === undefined) {
			this.#doing = { kind: "none" };
			this.#told?.menu(undefined, this.#pointAt(at));
			return;
		}
		did("hold");
		this.#cardOf(on)?.toggleAttribute("data-lifted", true);
		this.#element?.toggleAttribute("data-lifting", true);
		this.#inHand = on;
		const { x, y } = this.#pointAt(at);
		const grip = { x: x - box.x, y: y - box.y };
		this.#doing = { kind: "lift", id: on, from: at, box, grip, moved: false, at, over: undefined };
	}
	#cardOf(id: string): HTMLElement | null {
		return this.#world?.querySelector<HTMLElement>(`[data-card="${id}"]`) ?? null;
	}
	/** What was lifted stands where it was. */
	#letDown(): void {
		const doing = this.#doing;
		this.#doing = { kind: "none" };
		if (doing.kind === "lift") {
			this.#leave(doing);
			this.#put(doing.id, doing.box);
			this.#drop(doing.id);
		}
	}
	/** Which card one has in the hand, until it is where it goes. */
	#inHand: string | undefined;
	/** It is on the ground again. */
	#drop(id: string): void {
		this.#inHand = undefined;
		this.#cardOf(id)?.removeAttribute("data-lifted");
		this.#element?.removeAttribute("data-lifting");
	}

	// ---- A card in the hand, over another one

	/** Where what one holds is now: under the finger, wherever the map went meanwhile. */
	#boxOf({ at, box, grip }: Lift): Box {
		const { x, y } = this.#pointAt(at);
		return { ...box, x: x - grip.x, y: y - grip.y };
	}
	/** It goes with the finger, and says what would come of letting go here: at once, and no longer once it is moved on. */
	#carry(doing: Lift): void {
		const box = this.#boxOf(doing);
		this.#put(doing.id, box);
		const over = this.#under(doing.id, box);
		if (over?.id === doing.over?.id) {
			return;
		}
		this.#leave(doing);
		if (over === undefined) {
			return;
		}
		doing.over = over;
		this.#cardOf(over.id)?.toggleAttribute("data-joins", true);
		this.#cardOf(doing.id)?.toggleAttribute("data-joining", true);
		if (this.#words) {
			this.#words.textContent = over.joining.words;
			this.#words.toggleAttribute("data-on", true);
		}
		this.#label(over.id);
	}
	/**
	 * What card `id`, now at `box`, is laid on: the one its middle is on, else the one it covers most of. Its middle, not the
	 * finger: that hides what is under it, and one aims with the card.
	 */
	#under(id: string, box: Box): Over | undefined {
		const middle = { x: box.x + box.w / 2, y: box.y + box.h / 2 };
		const others = [...this.boxes].filter(([other]) => other !== id);
		const over = (other: string): Over | undefined => {
			const joining = this.#told?.joins(id, other);
			return joining && { id: other, joining };
		};
		const on = others.findLast(([, other]) => gap(other, middle) === 0);
		if (on !== undefined) {
			return over(on[0]);
		}
		return others
			.map(([other, there]) => ({ other, share: overlap(box, there) / Math.min(box.w * box.h, there.w * there.h) }))
			.filter(({ share }) => share >= COVERS)
			.toSorted((a, b) => b.share - a.share)
			.map(({ other }) => over(other))
			.find((each) => each !== undefined);
	}
	#leave(doing: Lift): void {
		if (doing.over !== undefined) {
			this.#cardOf(doing.over.id)?.removeAttribute("data-joins");
			this.#cardOf(doing.id)?.removeAttribute("data-joining");
			// The words stay in it while it fades.
			this.#words?.removeAttribute("data-on");
		}
		doing.over = undefined;
	}
	/** The words stand over the card they are about, clear of the finger, and never off the screen. */
	#label(id: string): void {
		const [rect, words] = [this.rect(id), this.#words];
		if (rect === undefined || words === undefined) {
			return;
		}
		const { offsetWidth: w, offsetHeight: h } = words;
		const most = Math.max(OFF.edge, this.size.w - w - OFF.edge);
		const x = Math.min(Math.max(rect.x + rect.width / 2 - w / 2, OFF.edge), most);
		const y = Math.max(rect.y - h - OFF.card, OFF.edge);
		words.style.transform = `translate(${x}px, ${y}px)`;
	}
	/** Near an edge the map goes along under what one holds: what it is meant for may be out of sight. */
	#goAlong(): void {
		if (this.#along !== undefined) {
			return;
		}
		const began = performance.now();
		let before = began;
		const step = (now: number) => {
			const doing = this.#doing;
			const ms = Math.min(40, Math.max(0, now - before));
			before = now;
			const by = doing.kind === "lift" && doing.moved ? this.#pull(doing.at) : { x: 0, y: 0 };
			if (doing.kind !== "lift" || (by.x === 0 && by.y === 0)) {
				this.#along = undefined;
				return;
			}
			const past = this.#past(this.camera);
			const part = Math.min(1, (now - began) / BRINK.ms) * BRINK.speed * ms;
			// Past the last card there is nothing to find.
			const go = (gone: number, to: number) => (Math.sign(gone) === Math.sign(to) ? 0 : (to * part) / this.camera.z);
			const { x, y, z } = this.camera;
			this.set({ x: x + go(past.x, by.x), y: y + go(past.y, by.y), z });
			this.#carry(doing);
			this.#along = requestAnimationFrame(step);
		};
		this.#along = requestAnimationFrame(step);
	}
	#along: number | undefined;
	/** Whereto it goes for a finger at `at`, and how fast, -1 to 1: the nearer the edge the faster. */
	#pull({ x, y }: Point): Point {
		const to = (at: number, long: number) => {
			const near = Math.min(1, Math.max(0, 1 - at / BRINK.px));
			const far = Math.min(1, Math.max(0, 1 - (long - at) / BRINK.px));
			return far ** 2 - near ** 2;
		};
		return { x: to(x, this.size.w), y: to(y, this.size.h) };
	}
	/** Let go over what it joins: it goes into that, or back to where it stood. */
	#lands(doing: Lift, over: Over): void {
		const { id, box } = doing;
		const card = this.#cardOf(id);
		const { z } = this.camera;
		const [from, to] = [this.#boxOf(doing), over.joining.stays ? undefined : this.boxes.get(over.id)];
		const placed = ({ x, y }: Point) => `${x * z}px ${y * z}px`;
		const done = () => {
			this.#leave(doing);
			this.#put(id, box);
			this.#drop(id);
			this.#told?.join(id, over.id);
		};
		if (card === null || still()) {
			done();
			return;
		}
		const into =
			to === undefined
				? { translate: placed(box), scale: 1, opacity: 1 }
				: {
						translate: placed({ x: to.x + (to.w - box.w) / 2, y: to.y + (to.h - box.h) / 2 }),
						scale: 0.3,
						opacity: 0,
					};
		const goes = card.animate([{ translate: placed(from) }, into], {
			duration: to === undefined ? 260 : 170,
			easing: to === undefined ? "cubic-bezier(0.2, 0.8, 0.2, 1)" : "ease-in",
			fill: "forwards",
		});
		goes.onfinish = () => {
			done();
			goes.cancel();
		};
	}
	#put(id: string, box: Box): void {
		const card = this.#cardOf(id);
		card?.style.setProperty("--x", String(box.x));
		card?.style.setProperty("--y", String(box.y));
	}
	readonly #move = (event: PointerEvent): void => {
		const at = this.#pointOf(event);
		const finger = this.#fingers.findIndex(({ id }) => id === event.pointerId);
		if (finger === -1) {
			return;
		}
		this.#fingers[finger] = { id: event.pointerId, ...at };
		const doing = this.#doing;
		switch (doing.kind) {
			case "press": {
				if (apart(doing.from, at) < SLACK) {
					return;
				}
				this.#unpress();
				this.#doing = doing.slides
					? { kind: "slide", from: doing.from, camera: this.camera }
					: { kind: "pan", last: at };
				this.#counts ??= pictures(doing.slides ? "slide" : "pan");
				did("move");
				return;
			}
			case "pan": {
				this.#shift(at.x - doing.last.x, at.y - doing.last.y);
				doing.last = at;
				this.#trail.push({ ...at, t: event.timeStamp });
				if (this.#trail.length > 12) {
					this.#trail.shift();
				}
				return;
			}
			case "slide": {
				this.set(this.#zoomed(doing.camera, doing.camera.z * 2 ** ((at.y - doing.from.y) / 130), doing.from));
				return;
			}
			case "pinch": {
				const [a, b] = this.#fingers;
				if (a && b) {
					const [before, now] = [middle(...doing.from), middle(a, b)];
					const near = this.#zoomed(doing.camera, (doing.camera.z * apart(a, b)) / apart(...doing.from), before);
					this.set({
						x: near.x + (before.x - now.x) / near.z,
						y: near.y + (before.y - now.y) / near.z,
						z: near.z,
					});
				}
				return;
			}
			case "lift": {
				doing.moved ||= apart(doing.from, at) > SLACK;
				doing.at = at;
				if (doing.moved) {
					this.#carry(doing);
					this.#goAlong();
				}
				return;
			}
			default:
		}
	};
	/** `camera` at size `z`, what is under `at` staying there; past the ends it gives way a little. */
	#zoomed(camera: Camera, z: number, at: Point): Camera {
		const least = this.#least;
		const soft = (value: number) => {
			if (value > MOST) {
				return MOST * (value / MOST) ** TOUGH;
			}
			return value < least ? least * (value / least) ** TOUGH : value;
		};
		const next = soft(z);
		return { x: camera.x + at.x / camera.z - at.x / next, y: camera.y + at.y / camera.z - at.y / next, z: next };
	}
	/** How far the middle of the screen is past the last cards. */
	#past({ x, y, z }: Camera): Point {
		const bounds = this.#bounds;
		if (bounds === undefined) {
			return { x: 0, y: 0 };
		}
		const { w, h } = this.size;
		const over = (value: number, from: number, long: number, view: number) => {
			// A third of a screen past its edges; and what is smaller than the screen may stand anywhere in it.
			const least = Math.min(from - view * 0.3, from + long - view);
			const most = Math.max(from + long - view * 0.7, from);
			return value < least ? value - least : Math.max(0, value - most);
		};
		return { x: over(x, bounds.x, bounds.w, w / z), y: over(y, bounds.y, bounds.h, h / z) };
	}
	#shift(dx: number, dy: number): void {
		const { x, y, z } = this.camera;
		const past = this.#past(this.camera);
		const part = (gone: number, by: number) => (gone !== 0 && Math.sign(gone) === -Math.sign(by) ? TOUGH : 1);
		this.set({ x: x - (dx / z) * part(past.x, dx), y: y - (dy / z) * part(past.y, dy), z });
	}

	readonly #up = (event: PointerEvent): void => {
		const finger = this.#fingers.findIndex(({ id }) => id === event.pointerId);
		if (finger === -1) {
			return;
		}
		this.#fingers.splice(finger, 1);
		this.#unpress();
		const doing = this.#doing;
		const at = this.#pointOf(event);
		if (doing.kind === "pinch") {
			const [left] = this.#fingers;
			// The one that stays goes on moving the map.
			this.#doing = left === undefined ? { kind: "none" } : { kind: "pan", last: left };
			this.#trail = [];
			this.#settle();
			return;
		}
		if (this.#fingers.length > 0) {
			return;
		}
		this.#doing = { kind: "none" };
		this.#tapped = undefined;
		switch (doing.kind) {
			case "press": {
				if (doing.on !== undefined && (this.rect(doing.on)?.width ?? 0) < HIT) {
					this.glide(this.at(doing.on, this.abreast));
				} else if (doing.on !== undefined) {
					this.#told?.open(doing.on);
				} else if (doing.slides) {
					this.#closer(at);
				} else {
					this.#tapped = { ...at, t: event.timeStamp };
				}
				return;
			}
			case "pan": {
				this.#throw(event.timeStamp);
				return;
			}
			case "slide": {
				this.#settle();
				return;
			}
			case "lift": {
				if (!doing.moved) {
					this.#drop(doing.id);
					this.#told?.menu(doing.id, this.#pointAt(at));
					return;
				}
				if (doing.over !== undefined) {
					this.#lands(doing, doing.over);
					return;
				}
				this.#leave(doing);
				this.#drop(doing.id);
				const on = (value: number) => Math.round(value / 20) * 20;
				const { x, y, ...long } = this.#boxOf(doing);
				const box = { ...long, x: on(x), y: on(y) };
				this.boxes.set(doing.id, box);
				this.#put(doing.id, box);
				this.#told?.place(doing.id, box);
				return;
			}
			default:
		}
	};
	readonly #cancel = (event: PointerEvent): void => {
		this.#unpress();
		this.#letDown();
		const finger = this.#fingers.findIndex(({ id }) => id === event.pointerId);
		if (finger !== -1) {
			this.#fingers.splice(finger, 1);
		}
		this.#settle();
	};
	/** Two taps on bare ground: from afar to reading size, and back. */
	#closer(at: Point): void {
		const { camera, reading } = this;
		if (camera.z > (this.abreast + reading) / 2) {
			this.glide(this.#held3(at));
			return;
		}
		const under = this.#pointAt(at);
		const near = [...this.boxes].toSorted(([, a], [, b]) => gap(a, under) - gap(b, under))[0];
		this.glide(near === undefined ? this.#around(under, reading) : this.at(near[0], reading));
	}
	/** Three beside each other, around what is under `at`. */
	#held3(at: Point): Camera {
		const under = this.#pointAt(at);
		const near = [...this.boxes].toSorted(([, a], [, b]) => gap(a, under) - gap(b, under))[0];
		return near === undefined ? this.all : this.at(near[0], this.abreast);
	}

	#throw(now: number): void {
		const recent = this.#trail.filter(({ t }) => now - t < 90);
		const [first, last] = [recent[0], recent.at(-1)];
		if (first === undefined || last === undefined || last.t - first.t < 8 || still()) {
			this.#settle();
			return;
		}
		let vx = (last.x - first.x) / (last.t - first.t);
		let vy = (last.y - first.y) / (last.t - first.t);
		let before = performance.now();
		const step = (at: number) => {
			const ms = Math.min(40, Math.max(1, at - before));
			before = at;
			const past = this.#past(this.camera);
			const drag = past.x !== 0 || past.y !== 0 ? 0.98 : FRICTION;
			vx *= drag ** ms;
			vy *= drag ** ms;
			this.#shift(vx * ms, vy * ms);
			if (Math.hypot(vx, vy) < 0.04) {
				this.#settle();
			} else {
				this.#frame = requestAnimationFrame(step);
			}
		};
		this.#isRolling = true;
		this.#frame = requestAnimationFrame(step);
	}
	/** Whether it goes on by itself: a finger that comes down then stops it, and opens nothing. */
	#isRolling = false;
	/** It comes to rest: back from past its end, and at reading size with a card in the middle. */
	#settle(): void {
		this.#isRolling = false;
		const { camera, reading, size } = this;
		const z = Math.min(MOST, Math.max(this.#least, camera.z));
		const kept = z === camera.z ? camera : this.#zoomed(camera, z, { x: size.w / 2, y: size.h / 2 });
		const past = this.#past(kept);
		let to = { x: kept.x - past.x, y: kept.y - past.y, z };
		if (Math.abs(Math.log(z / reading)) < 0.14) {
			const centre = to.x + size.w / 2 / z;
			const near = [...this.boxes.values()]
				.filter((box) => box.y < to.y + size.h / z && box.y + box.h > to.y)
				.map((box) => box.x + box.w / 2)
				.toSorted((a, b) => Math.abs(a - centre) - Math.abs(b - centre))[0];
			if (near !== undefined && Math.abs(near - centre) * z < MAGNET) {
				to = { x: near - size.w / 2 / reading, y: to.y + (size.h / 2) * (1 / z - 1 / reading), z: reading };
			}
		}
		if (Math.hypot((to.x - camera.x) * z, (to.y - camera.y) * z) > 0.5 || Math.abs(to.z - camera.z) > 0.001) {
			this.glide(to, 260);
		}
	}
	readonly #wheel = (event: WheelEvent): void => {
		event.preventDefault();
		if (event.ctrlKey) {
			this.set(
				this.#zoomed(this.camera, this.camera.z * Math.exp(-event.deltaY / 100), this.#pointOf(event as never)),
			);
		} else {
			this.#shift(-event.deltaX, -event.deltaY);
		}
	};
}
/** What floats over the map has presses of its own. */
const isSolid = ({ target }: Event) => target instanceof Element && target.closest("[data-solid]") !== null;
/** How much of each other two boxes cover. */
const overlap = (a: Box, b: Box) =>
	Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) *
	Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const gap = (box: Box, { x, y }: Point) =>
	Math.hypot(Math.max(box.x - x, 0, x - box.x - box.w), Math.max(box.y - y, 0, y - box.y - box.h));
