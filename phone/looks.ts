// Where the map goes on a phone: where one begins on a sector, all of it, and one card in sight.

import type { Placed, Point } from "../geometry.ts";
import type { Scene } from "../grid/scene.ts";
import { doing } from "../kurowire.ts";
import { abreastAt, allOf, around, atCard, beginAt, HIT } from "./sizes.ts";

/** As a finger's glides go (`hand.ts`). */
const GLIDE = { ms: 300, ease: 4 };
/** What of a card has to be in sight, in pixels: with the thumb's line at the foot of the map. */
const CLEAR = { edge: 0, foot: 60 };

type Seen = Pick<Scene, "boxes" | "camera" | "now" | "statuses">;

/** Shows the sector as one comes to it: who needs one is in sight, else who leads the others, else the first there. */
export function beginOn(seen: Seen): void {
	const { boxes, camera, now, statuses } = seen;
	const { data, sector } = now();
	const here = data.agents.filter((agent) => agent.sector === sector);
	const first =
		here.find(({ id }) => doing({ data, statuses }, id).tone === "needs") ??
		here.find(({ operator }) => operator) ??
		here[0];
	const all = boxes.all();
	const box = (first === undefined ? undefined : boxes.of(first.cell ?? first.id)) ?? all[0];
	if (box === undefined) {
		return;
	}
	const to = beginAt(box, all, camera.size);
	camera.jump(to);
	const isKnown = () => here.every(({ id }) => statuses.knows(id));
	if (isKnown()) {
		return;
	}
	// As a page comes nobody knows yet who needs one: it goes there then, unless the map was moved meanwhile.
	const leave = statuses.subscribe(() => {
		const isMoved = camera.value !== to;
		if (isMoved || isKnown()) {
			leave();
		}
		if (!isMoved && isKnown()) {
			beginOn(seen);
		}
	});
}

/** Shows all of the sector, or the cards `ids`. */
export function showAllOn({ boxes, camera }: Seen, ids?: readonly string[], glides = true): void {
	const some = boxes.all().filter(({ id }) => ids === undefined || ids.includes(id));
	const to = allOf(some, camera.size);
	if (to === undefined) {
		return;
	}
	if (glides) {
		camera.glide(to, GLIDE.ms, GLIDE.ease);
	} else {
		camera.jump(to);
	}
}

/** Shows what an operator points at: a spot, one card, or several of them. */
export function guideOn(seen: Seen, some: readonly Placed[], spot: Point | undefined): void {
	const { camera } = seen;
	const [only] = some;
	if (spot !== undefined) {
		const zoom = Math.max(camera.value.zoom, abreastAt(camera.size));
		camera.glide(around(spot, camera.size, zoom), GLIDE.ms, GLIDE.ease);
	} else if (only !== undefined && some.length === 1) {
		showOn(seen, only.id);
	} else {
		showAllOn(
			seen,
			some.map(({ id }) => id),
		);
	}
}

/** Has card `id` be in sight, and large enough to be hit. */
export function showOn({ boxes, camera }: Seen, id: string): void {
	const box = boxes.of(id);
	if (box === undefined) {
		return;
	}
	const { size, value } = camera;
	const [left, top] = [(box.x - value.x) * value.zoom, (box.y - value.y) * value.zoom];
	const [right, bottom] = [left + box.w * value.zoom, top + box.h * value.zoom];
	const isIn = left >= CLEAR.edge && top >= CLEAR.edge && right <= size.width && bottom <= size.height - CLEAR.foot;
	if (!isIn || right - left < HIT) {
		camera.glide(atCard(box, boxes.all(), size, Math.max(value.zoom, abreastAt(size))), GLIDE.ms, GLIDE.ease);
	}
}
