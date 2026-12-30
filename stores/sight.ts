// What each card has on it: by how large that one is on the screen, and whether it is in sight. A card with nothing on it is
// one element in the colour of its state, so hundreds cost little more than a picture of them. It goes by where the cards
// stand, which is known: the browser isn't asked. It is decided as the view rests, or while that goes slowly, so nothing
// comes or goes under way. Then the cards are filled from the middle outwards, as many in a picture as fit into it.

import { useSyncExternalStore } from "react";
import { type Box, centreOf, overlapping, type Placed } from "../geometry.ts";
import { type CameraStore, FAR } from "./camera.ts";
import { Signal } from "./signal.ts";

/** `near`: what it holds; from afar, `glance`: who it is and what that does; `name`: that alone; `mark`: nothing but its colour. */
export type Level = "near" | "glance" | "name" | "mark";
export interface Look {
	readonly level: Level;
	/** Whether nothing is on it, as it is out of sight, or not filled yet. */
	readonly isBare: boolean;
}

/** How wide a card is on the screen, in pixels, from which on it says who it is, and what that does. */
const NAMED = 46;
const GLANCED = 90;
/** And how high. */
const NAME_HIGH = 22;
const GLANCE_HIGH = 44;

/** What there is room for on `box`, seen at `zoom`. */
export function levelAt({ w, h }: Pick<Box, "w" | "h">, zoom: number): Level {
	if (zoom >= FAR) {
		return "near";
	}
	if (w * zoom >= GLANCED && h * zoom >= GLANCE_HIGH) {
		return "glance";
	}
	return w * zoom >= NAMED && h * zoom >= NAME_HIGH ? "name" : "mark";
}

const levelsAtDesk = () => levelAt;

/** Each look is one object, so that who has it knows it again. */
const looksOf = (level: Level): readonly [Look, Look] => [
	{ level, isBare: false },
	{ level, isBare: true },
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
	readonly #camera: CameraStore;
	readonly #boxes: () => readonly Placed[];
	#levels: () => typeof levelAt = levelsAtDesk;

	/** `boxes`: where every card of the sector shown is now. */
	constructor(camera: CameraStore, boxes: () => readonly Placed[]) {
		super();
		this.#camera = camera;
		this.#boxes = boxes;
	}

	/** Says what there is room for on a card by `levels`, asked anew for each look; without it as on a desk. */
	goBy(levels: () => typeof levelAt = levelsAtDesk): void {
		this.#levels = levels;
	}

	of(id: string): Look {
		return this.#looks.get(id) ?? UNKNOWN;
	}

	/** Looks where the cards are now, and has each get what it is to have on it. */
	readonly look = (): void => {
		const { size, value } = this.#camera;
		if (size.width === 0) {
			return;
		}
		const view = this.#camera.view();
		const around = SOON / value.zoom;
		const sight = { x: view.x - around, y: view.y - around, w: view.w + 2 * around, h: view.h + 2 * around };
		const middle = centreOf(view);
		const far = (box: Box) => Math.hypot(centreOf(box).x - middle.x, centreOf(box).y - middle.y);
		const boxes = this.#boxes();
		const level = this.#levels();
		this.#forget(boxes);
		this.#line = boxes
			.map((box) => ({
				id: box.id,
				look: lookOf(level(box, value.zoom), !overlapping(box, sight)),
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
