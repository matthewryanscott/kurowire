// What each card has on it: by how large that one is on the screen, and whether it is in sight. A card with nothing on it is
// one element in the colour of its state, so hundreds cost little more than a picture of them. It goes by where the cards
// stand, which is known: the browser isn't asked. It is decided as the view rests, or while that goes slowly, so nothing
// comes or goes under way. Then the cards are filled from the middle outwards, as many in a picture as fit into it. In the same
// way what they say from afar is laid out anew once the view rests closer or further away: of all at once the page stood still.

import { useState, useSyncExternalStore } from "react";
import { type Box, centreOf, overlapping, type Placed } from "../geometry.ts";
import { sure } from "../sure.ts";
import type { CameraStore } from "./camera.ts";
import { type Level, levelAtDesk, levelOn, type Which } from "./levels.ts";
import { measures } from "./measures.ts";
import { Signal } from "./signal.ts";

export interface Look {
	readonly level: Level;
	/** Whether nothing is on it, as it is out of sight, or not filled yet. */
	readonly isBare: boolean;
	/** From how close what it says from afar was laid out: that is how large its letters are, and what has room. */
	readonly zoom: number;
}

/** What there is room for on card `box` at `zoom`; `was`: what it had last. */
export type Levels = (box: Placed, zoom: number, was: Level | undefined, which: Which) => Level;
export const onPhone: Levels = (box, zoom, was) => levelOn(box, { zoom, letters: measures().letters, was });
const atDesk: Levels = (box, zoom, was, which) => levelAtDesk(box, { zoom, letters: measures().letters, was }, which);

/** What the cards are, and what is selected. */
export interface Cards {
	/** Those that hold several, cells and groups; and those that are to be seen rather than read, boards and widgets. */
	readonly several: ReadonlySet<string>;
	readonly pictures: ReadonlySet<string>;
	/** The one thing that is selected, and the card that it is or is in; `undefined`: none is, or several are. */
	readonly only: { readonly id: string; readonly card: string } | undefined;
}
const NO_CARDS: Cards = { several: new Set(), pictures: new Set(), only: undefined };
const none = (): Cards => NO_CARDS;

/** Each look is one object, so that who has it knows it again. */
const looksOf = (level: Level): readonly [Look, Look] => [
	{ level, isBare: false, zoom: 1 },
	{ level, isBare: true, zoom: 1 },
];
const LOOKS: Readonly<Record<Level, readonly [full: Look, bare: Look]>> = {
	near: looksOf("near"),
	glance: looksOf("glance"),
	name: looksOf("name"),
	mark: looksOf("mark"),
};
const lookOf = (level: Level, isBare: boolean): Look => LOOKS[level][isBare ? 1 : 0];
export const NEAR = lookOf("near", false);
const UNKNOWN = lookOf("near", true);

/** How far around the view, in pixels, a card counts as in sight. */
const SOON = 240;
/**
 * What it takes to fill a card or to clear it, and how much of that goes into one picture. Chrome styles all of the page anew
 * for whatever comes or goes, be it one card or twenty (Pi has four rules with `:has()` that ask for it). Where a picture
 * takes that long all goes into one, once the view rests; on its way there only what is in view already.
 */
const COSTS: Readonly<Record<Level, number>> = { near: 4, glance: 1, name: 0.5, mark: 0.2 };
const costOf = ({ level, isBare }: Look): number => (isBare ? COSTS.mark : COSTS[level]);
const A_PICTURE = 8;
const A_PICTURE_UNDER_WAY = 2;
/** So long a picture takes in which cards are filled, in milliseconds, where that is dear: two of them were missed. */
const DEAR = 45;

export class SightStore extends Signal {
	readonly #looks = new Map<string, Look>();
	/** What is to change, the nearest to the middle first. */
	#line: readonly { readonly id: string; readonly look: Look; readonly isInView: boolean }[] = [];
	#frame = 0;
	/** Whether it was dear to fill some the last time. */
	#isDear = false;
	/** Of a card that says something from afar, laid out for where the view rested last, by the measures (`measures.ts`) of then. */
	#sized = { by: measures(), near: LOOKS.near[0], glance: LOOKS.glance[0], name: LOOKS.name[0] };
	/** Whether all are laid out anew at once as the view rests: a phone's map does that by itself, with what is near, too. */
	isAtOnce = false;
	readonly #camera: CameraStore;
	readonly #boxes: () => readonly Placed[];
	#cards = none;
	#levels: Levels = atDesk;
	/** What was pressed last to be read or written in, or brought there by the keys: it counts as chosen while it alone is selected. */
	#pressed: string | undefined;

	/** `boxes`: where every card of the sector shown is now. */
	constructor(camera: CameraStore, boxes: () => readonly Placed[]) {
		super();
		this.#camera = camera;
		this.#boxes = boxes;
	}

	/** Has it know what the cards are, and what is selected. */
	goByCards(cards: () => Cards): void {
		this.#cards = cards;
	}

	/** `id` is to be read or written in, once nothing is being pressed any more. */
	choose(id: string | undefined): void {
		this.#pressed = id;
	}

	/** `id` is only carried: seen from afar it stays as it is. */
	pass(id: string): void {
		if (this.#pressed === id && this.of(id).level !== "near") {
			this.#pressed = undefined;
		}
	}

	/** Says what there is room for on a card by `levels`, and that all are laid out anew at once; without them as on a desk. */
	goBy(levels?: Levels): void {
		this.#levels = levels ?? atDesk;
		this.isAtOnce = levels !== undefined;
	}

	of(id: string): Look {
		return this.#looks.get(id) ?? UNKNOWN;
	}

	#lookOf(level: Level, isBare: boolean): Look {
		return isBare || level === "mark" || (level === "near" && !this.isAtOnce)
			? lookOf(level, isBare)
			: this.#sized[level];
	}

	/** Takes where the view rests, and how large the letters are: what cards say goes by that. On the way it stays as it was. */
	#size(): void {
		const { rested: zoom } = this.#camera;
		if (this.#sized.glance.zoom === zoom && this.#sized.by === measures()) {
			return;
		}
		const [near, glance, name] = [LOOKS.near, LOOKS.glance, LOOKS.name].map(([look]) => ({ ...look, zoom }));
		this.#sized = { by: measures(), near: sure(near), glance: sure(glance), name: sure(name) };
		if (this.isAtOnce) {
			for (const [id, { level, isBare }] of this.#looks) {
				this.#looks.set(id, this.#lookOf(level, isBare));
			}
			this.tell();
		}
	}

	/** Looks where the cards are now, and has each get what it is to have on it. */
	readonly look = (): void => {
		const { size, value } = this.#camera;
		if (size.width === 0) {
			return;
		}
		this.#size();
		const view = this.#camera.view();
		const around = SOON / value.zoom;
		const sight = { x: view.x - around, y: view.y - around, w: view.w + 2 * around, h: view.h + 2 * around };
		const middle = centreOf(view);
		const far = (box: Box) => Math.hypot(centreOf(box).x - middle.x, centreOf(box).y - middle.y);
		const boxes = this.#boxes();
		const level = this.#levels;
		const { several, pictures, only } = this.#cards();
		const chosen = only?.id === this.#pressed ? only?.card : undefined;
		const which = (id: string): Which =>
			(id === chosen && "chosen") || (several.has(id) && "several") || (pictures.has(id) ? "picture" : "one");
		this.#forget(boxes);
		this.#line = boxes
			.map((box) => ({
				id: box.id,
				look: this.#lookOf(
					level(box, value.zoom, this.#looks.get(box.id)?.level, which(box.id)),
					!overlapping(box, sight),
				),
				isInView: overlapping(box, view),
				away: far(box),
			}))
			.filter(({ id, look }) => this.#looks.get(id) !== look)
			.toSorted((one, other) => one.away - other.away);
		if (this.#frame === 0 && this.#line.length > 0) {
			this.#frame = requestAnimationFrame(this.#step);
		}
	};

	stop(): void {
		cancelAnimationFrame(this.#frame);
		this.#frame = 0;
	}

	#forget(boxes: readonly Placed[]): void {
		if (boxes.length >= this.#looks.size) {
			return;
		}
		const here = new Set(boxes.map(({ id }) => id));
		for (const id of this.#looks.keys()) {
			if (!here.has(id)) {
				this.#looks.delete(id);
			}
		}
	}

	/** Whether what is in the line can wait. */
	#waits(): boolean {
		const { moving, isSlow, isGoing } = this.#camera;
		if (!moving) {
			return false;
		}
		return !isSlow || (this.#isDear && (isGoing || !this.#line.some(({ isInView }) => isInView)));
	}

	/** How much goes into one picture now. */
	#most(): number {
		if (this.#isDear) {
			return Number.POSITIVE_INFINITY;
		}
		return this.#camera.moving ? A_PICTURE_UNDER_WAY : A_PICTURE;
	}

	readonly #step = (now: number): void => {
		this.#frame = 0;
		// It is looked again once the view rests, or goes slowly.
		if (this.#waits()) {
			this.#line = [];
			return;
		}
		const most = this.#most();
		let cost = 0;
		let many = 0;
		for (const { id, look } of this.#line) {
			cost += Math.max(costOf(this.of(id)), costOf(look));
			if (many > 0 && cost > most) {
				break;
			}
			this.#looks.set(id, look);
			many += 1;
		}
		this.#line = this.#line.slice(many);
		if (many > 0) {
			this.tell();
			// The next picture comes when this one is done. Many at once take long anywhere: that tells nothing.
			requestAnimationFrame((then) => {
				const isLong = then - now > DEAR;
				if (!isLong || cost <= A_PICTURE) {
					this.#isDear = isLong;
				}
			});
		}
		if (this.#line.length > 0) {
			this.#frame = requestAnimationFrame(this.#step);
		}
	};
}

export const useLookOf = (store: SightStore, id: string): Look =>
	useSyncExternalStore(store.subscribe, () => store.of(id));

/** From how close what card `id` says from afar is laid out. On a desk one that comes near keeps it, for as long as that is still there. */
export function useLaidFrom(store: SightStore, id: string): number {
	const { level, zoom } = useLookOf(store, id);
	const [last, setLast] = useState(zoom);
	const now = level === "near" && !store.isAtOnce ? last : zoom;
	if (now !== last) {
		setLast(now);
	}
	return now;
}
