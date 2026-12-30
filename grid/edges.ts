// The map moves along while a finger carries something near its edge: on a phone what one carries it to is often out of sight.

import type { PointerEvent } from "react";
import { type Box, boundsOf } from "../geometry.ts";
import type { Scene } from "./scene.ts";

/** How near the edge that begins, in pixels on the screen, and how fast the map goes at the very edge, in a millisecond. */
const NEAR = 44;
const FASTEST = 0.6;
/** How long it takes to get as fast as that. */
const GENTLY_MS = 400;
/** How far past the last card the map goes, in screens: nobody is carried off into empty ground. */
const PAST = 0.33;
/** How far one that was taken that near has to go on towards the edge first. */
const TOWARDS = 8;
/** The longest a picture counts for: one that came late doesn't throw the map. */
const LATE_MS = 40;

const SIDES = ["left", "right", "top", "bottom"] as const;
type Far = Readonly<Record<(typeof SIDES)[number], number>>;
interface Pointed {
	readonly clientX: number;
	readonly clientY: number;
}

/** `from` and `by`, no further than `least` and `most`; what is past them already stays where it is. */
const upTo = (from: number, by: number, least: number, most: number): number =>
	by < 0 ? Math.max(from + by, Math.min(from, least)) : Math.min(from + by, Math.max(from, most));

/** Follows what is carried, from where it was taken. */
export class Edges {
	readonly #scene: Scene;
	/** From how near each side counts: what is taken near one doesn't run off with the map at once. */
	readonly #near: Far;
	/** What all the cards took up as it was taken: what is carried is to stretch nothing. */
	readonly #ground: Box | undefined;
	#last: PointerEvent | undefined;
	#picture = 0;
	#at = 0;
	#began = 0;

	constructor(scene: Scene, from: Pointed) {
		this.#scene = scene;
		this.#ground = boundsOf(scene.boxes.all());
		const far = this.#farOf(from);
		const near = (side: keyof Far) => Math.max(0, Math.min(NEAR, far[side] - TOWARDS));
		this.#near = { left: near("left"), right: near("right"), top: near("top"), bottom: near("bottom") };
	}

	#farOf({ clientX: x, clientY: y }: Pointed): Far {
		const stage = this.#scene.stage.current?.getBoundingClientRect();
		return stage === undefined
			? { left: NEAR, right: NEAR, top: NEAR, bottom: NEAR }
			: { left: x - stage.left, right: stage.right - x, top: y - stage.top, bottom: stage.bottom - y };
	}

	/** The finger is at `event`. `again`: what goes along with it, once the map has moved under it. */
	follow(event: PointerEvent, again: (event: PointerEvent) => void): void {
		if (event.pointerType !== "touch") {
			return;
		}
		this.#last = event;
		if (this.#picture === 0 && this.#pull() !== undefined) {
			this.#began = performance.now();
			this.#at = this.#began;
			this.#picture = requestAnimationFrame(() => this.#go(again));
		}
	}

	/** How much each way, 0 to 1: more, the nearer the edge. `undefined`: it is near none. */
	#pull(): { readonly x: number; readonly y: number } | undefined {
		if (this.#last === undefined) {
			return undefined;
		}
		const far = this.#farOf(this.#last);
		const [left, right, top, bottom] = SIDES.map((side) => {
			const near = this.#near[side];
			const share = near === 0 ? 0 : Math.min(1, Math.max(0, 1 - far[side] / near));
			return share * share;
		}) as [number, number, number, number];
		const [x, y] = [left - right, top - bottom];
		return x === 0 && y === 0 ? undefined : { x, y };
	}

	#go(again: (event: PointerEvent) => void): void {
		this.#picture = 0;
		const pull = this.#pull();
		if (pull === undefined || this.#last === undefined) {
			return;
		}
		const now = performance.now();
		const way = FASTEST * Math.min(1, (now - this.#began) / GENTLY_MS) * Math.min(LATE_MS, now - this.#at);
		this.#at = now;
		const { camera } = this.#scene;
		const { x, y, zoom } = camera.value;
		const ground = this.#ground ?? camera.view();
		const [w, h] = [camera.size.width / zoom, camera.size.height / zoom];
		camera.set({
			x: upTo(x, (-pull.x * way) / zoom, ground.x - w * PAST, ground.x + ground.w - w * (1 - PAST)),
			y: upTo(y, (-pull.y * way) / zoom, ground.y - h * PAST, ground.y + ground.h - h * (1 - PAST)),
			zoom,
		});
		again(this.#last);
		this.#picture = requestAnimationFrame(() => this.#go(again));
	}

	readonly letGo = (): void => {
		cancelAnimationFrame(this.#picture);
		this.#picture = 0;
		this.#last = undefined;
	};
}
