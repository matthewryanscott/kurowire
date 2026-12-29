// What notes on the move would join if they were let go now: a group they are over, or a note, once the pointer rests on
// it. Merely moved past a note or laid partly over one, they stay by themselves.

import type { PointerEvent } from "react";
import { type Box, inside, type Point } from "../geometry.ts";
import type { Scene } from "./scene.ts";

/** For how long the pointer rests on a note before those it holds would join that, and what still counts as rest, on the screen. */
const REST = { ms: 320, slack: 6 };
/** How much of a note's edge isn't it, on each side: who lays one beside another comes over that. */
const EDGE = 0.12;

const middleOf = ({ x, y, w, h }: Box): Box => ({
	x: x + w * EDGE,
	y: y + h * EDGE,
	w: w * (1 - 2 * EDGE),
	h: h * (1 - 2 * EDGE),
});

/** What they join, and before which of those in it. */
export interface Joining {
	readonly into: string;
	readonly before?: string;
}

interface Pointed {
	readonly clientX: number;
	readonly clientY: number;
}

/** Follows the pointer that holds the notes `which`, and shows what would come of letting go. */
export class JoinTarget {
	readonly #scene: Scene;
	readonly #which: ReadonlySet<string>;
	#now: Joining | undefined;
	/** The note the pointer is on, where and since when it rests there. */
	#on: { readonly id: string; readonly from: Pointed } | undefined;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#at: Point = { x: 0, y: 0 };

	constructor(scene: Scene, which: ReadonlySet<string>) {
		this.#scene = scene;
		this.#which = which;
	}

	/** What they would join now. */
	get now(): Joining | undefined {
		return this.#now;
	}

	readonly follow = (event: PointerEvent, at: Point): void => {
		this.#at = at;
		const { groups, pins } = this.#scene.now().data;
		// Only notes join: what else is held along with them, or a whole group, stays what it is.
		if (event.altKey || ![...this.#which].every((id) => pins.some((pin) => pin.id === id))) {
			this.#leave();
			return;
		}
		const over = this.#scene.boxes.all().findLast((box) => !this.#which.has(box.id) && inside(box, at));
		const group = groups.find(({ id }) => id === over?.id);
		if (group !== undefined) {
			this.#leave();
			const before = slotIn(group.id, event);
			this.#show(before === undefined ? { into: group.id } : { into: group.id, before });
			return;
		}
		const note = pins.find(({ id }) => id === over?.id);
		if (note === undefined || over === undefined || !inside(middleOf(over), at)) {
			this.#leave();
		} else if (this.#now?.into === note.id) {
			this.#show(this.#now);
		} else {
			this.#rest(note.id, event);
		}
	};

	/** The pointer is on note `id`: unless it goes on, that is meant. */
	#rest(id: string, { clientX, clientY }: Pointed): void {
		const goesOn =
			this.#on?.id !== id ||
			Math.hypot(clientX - this.#on.from.clientX, clientY - this.#on.from.clientY) > REST.slack;
		if (goesOn) {
			this.#leave();
			this.#on = { id, from: { clientX, clientY } };
			this.#timer = setTimeout(() => this.#show({ into: id }), REST.ms);
		}
	}

	#show(joining: Joining): void {
		this.#now = joining;
		const { data } = this.#scene.now();
		const { into, before } = joining;
		const group = data.groups.find(({ id }) => id === into);
		const note = data.pins.find(({ id }) => id === into);
		const name = group?.name ?? note?.name ?? "";
		const isIn = [...this.#which].every((id) => group?.notes.includes(id));
		const words = group === undefined ? `Group with ${name}` : `Put into ${name}`;
		this.#scene.mark({
			guides: [],
			joins: { id: into, before, words: isIn ? "" : words, at: this.#at, isNote: group === undefined },
		});
	}

	#leave(): void {
		clearTimeout(this.#timer);
		this.#on = undefined;
		this.#now = undefined;
		this.#scene.mark({ joins: undefined });
	}

	/** The pointer let go of them at `at`: what they join. */
	end(event: PointerEvent, at: Point): Joining | undefined {
		const armed = this.#now;
		this.follow(event, at);
		const joining = this.#now;
		this.#leave();
		return armed === undefined ? undefined : joining;
	}

	readonly drop = (): void => clearTimeout(this.#timer);
}

/** The note of group `id` before whose row the pointer is; `undefined`: after all of them. */
function slotIn(id: string, { clientX, clientY }: Pointed): string | undefined {
	const row = document
		.elementsFromPoint(clientX, clientY)
		.map((element) => element.closest<HTMLElement>("[data-kurowire-note-id]"))
		.find(
			(each) => each !== null && each.closest<HTMLElement>("[data-kurowire-group]")?.dataset.kurowireGroup === id,
		);
	if (row === undefined || row === null) {
		return undefined;
	}
	const { top, height } = row.getBoundingClientRect();
	const next = clientY < top + height / 2 ? row : row.nextElementSibling;
	return next instanceof HTMLElement ? next.dataset.kurowireNoteId : undefined;
}
