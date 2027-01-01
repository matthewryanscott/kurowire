// What the notes on the grid show, each in an element of its own that goes from card to card: a note put into a group, out of
// it or to another sector is on another card then, and whoever writes in it goes on in the very same editor, with the caret
// where it was.

import type { ThingId } from "@earendil-works/pi-roam/v1";
import { caretOf } from "../grid/caret-place.ts";
import { focused } from "../writing.ts";
import { Signal } from "./signal.ts";

interface Body {
	readonly id: string;
	readonly thing: ThingId;
	readonly preview: boolean;
	readonly element: HTMLElement;
	/** The card it is on. */
	place: HTMLElement | undefined;
	/** The cards it was taken from while they are still there, the last one last: that has it back once this one goes. */
	under: readonly HTMLElement[];
	/** What brings back what is lost as an element is moved: how far it was scrolled, and the caret. */
	back: { readonly hadCaret: boolean; readonly put: () => void } | undefined;
}
/** One to draw. */
export type Drawn = Pick<Body, "id" | "thing" | "element" | "preview">;

export class BodyStore extends Signal {
	readonly #bodies = new Map<string, Body>();
	#all: readonly Drawn[] = [];
	#written: string | undefined;
	#lost: string | undefined;

	readonly all = (): readonly Drawn[] => this.#all;
	/** The note one writes in: its editor stays, whatever becomes of its card. */
	readonly written = (): string | undefined => this.#written;

	/** The note one wrote in until its editor went, as when it was deleted: one has pressed nothing since. */
	readonly lost = (): string | undefined => this.#lost;

	write(id: string | undefined): void {
		const was = this.#written;
		// Taken off its card this moment, it has the caret again on the next one.
		if (was === id || (id === undefined && this.#isBetween(was))) {
			return;
		}
		this.#written = id;
		const isNowhere = document.activeElement === null || document.activeElement === document.body;
		this.#lost = id === undefined && isNowhere ? was : undefined;
		this.#sweep(was);
		this.tell();
	}

	/** One pressed elsewhere: the caret goes back to none. */
	forget(): void {
		this.#lost = undefined;
		for (const body of this.#bodies.values()) {
			if (body.back !== undefined) {
				body.back = { ...body.back, hadCaret: false };
			}
		}
	}

	#isBetween(id: string | undefined): boolean {
		const body = this.#bodies.get(id ?? "");
		return body !== undefined && body.place === undefined && body.back?.hadCaret === true;
	}

	/** Shows note `id` in `place`, a card. */
	enter(id: string, thing: ThingId, place: HTMLElement, preview = false): void {
		let body = this.#bodies.get(id);
		if (body === undefined || body.thing !== thing || body.preview !== preview) {
			body = { id, thing, preview, element: document.createElement("div"), place, under: [], back: undefined };
			body.element.dataset.kurowireNote = id;
			this.#bodies.set(id, body);
			this.#changed();
		}
		if (body.place !== undefined && body.place !== place) {
			body.under = [...body.under, body.place];
		}
		body.place = place;
		place.append(body.element);
		body.back?.put();
		body.back = undefined;
	}

	/** Card `place` goes: what it showed is there for the next one that comes at once. */
	leave(id: string, place: HTMLElement): void {
		const body = this.#bodies.get(id);
		if (body === undefined) {
			return;
		}
		if (body.place !== place) {
			body.under = body.under.filter((each) => each !== place);
			return;
		}
		const under = body.under.at(-1);
		body.under = body.under.slice(0, -1);
		body.back = under === undefined ? leaving(body.element) : undefined;
		body.place = under;
		if (under === undefined) {
			body.element.remove();
			queueMicrotask(() => this.#sweep(id));
		} else {
			under.append(body.element);
		}
	}

	#sweep(id: string | undefined): void {
		const body = this.#bodies.get(id ?? "");
		if (body !== undefined && body.place === undefined && body.id !== this.#written) {
			this.#bodies.delete(body.id);
			this.#changed();
		}
	}

	#changed(): void {
		this.#all = [...this.#bodies.values()];
		this.tell();
	}
}

/** Notes how `element` is scrolled and where the caret is in it, before it is moved. */
function leaving(element: HTMLElement): NonNullable<Body["back"]> {
	const field = focused();
	const hadCaret = element.contains(document.activeElement);
	const caret = hadCaret && field !== null ? caretOf(field) : undefined;
	const scrolled = allIn(element)
		.filter(({ scrollTop, scrollLeft }) => scrollTop !== 0 || scrollLeft !== 0)
		.map((each) => ({ each, top: each.scrollTop, left: each.scrollLeft }));
	const back = {
		hadCaret,
		put: () => {
			for (const { each, top, left } of scrolled) {
				each.scrollTo({ top, left, behavior: "instant" });
			}
			if (hadCaret && field instanceof HTMLElement) {
				field.focus({ preventScroll: true });
				caret?.putBack();
			}
		},
	};
	return back;
}

/** All elements in `tree`, in the trees of their own that some have too: an editor's. */
const allIn = (tree: ParentNode): Element[] =>
	[...tree.querySelectorAll("*")].flatMap((each) => [
		each,
		...(each.shadowRoot === null ? [] : allIn(each.shadowRoot)),
	]);
