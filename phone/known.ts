// Which hints for the first time somebody knows already, on this device: seen to its end, or done by themselves before.

import { keyOf } from "../kept-key.ts";
import { Signal } from "../stores/signal.ts";

/** One finger moves the map and two zoom it; a swipe goes to the next one; a card that is held comes off the ground. */
export type Hint = "move" | "swipe" | "hold";
const ALL: readonly Hint[] = ["move", "swipe", "hold"];
const KEY = keyOf("hints");

class KnownStore extends Signal {
	readonly #known = new Set<Hint>(read());

	has(hint: Hint): boolean {
		return this.#known.has(hint);
	}
	learn(hint: Hint): void {
		if (this.#known.has(hint)) {
			return;
		}
		this.#known.add(hint);
		try {
			localStorage.setItem(KEY, JSON.stringify([...this.#known]));
		} catch {
			// It holds until the page is loaded again.
		}
		this.tell();
	}
}
function read(): readonly Hint[] {
	try {
		const kept = JSON.parse(localStorage.getItem(KEY) ?? "[]") as readonly unknown[];
		return ALL.filter((hint) => kept.includes(hint));
	} catch {
		return [];
	}
}
let store: KnownStore | undefined;
/** Asked for first by the page: `localStorage` isn't there where only its rules are read. */
export function known(): KnownStore {
	store ??= new KnownStore();
	return store;
}
/** One has done it by oneself: the hint for it goes, or never comes. */
export const did = (hint: Hint): void => known().learn(hint);
