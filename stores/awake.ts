// Whose conversation somebody asked for on this page, though its agent does nothing: they are about to write to it, or
// opened something in it. Pi runs an agent's process for as long as its conversation is shown, so every other card shows
// the end of it as still text (`cards/still.tsx`).

import { useSyncExternalStore } from "react";
import { Signal } from "./signal.ts";

/** How long one waits for a conversation: its agent's process may only now be started. */
export const PATIENCE = 8000;

/** A conversation's own element. */
type There = HTMLElement;

export class AwakeStore extends Signal {
	#asked: ReadonlySet<string> = new Set();
	/** Those that are alive and seen. */
	readonly #there = new Map<string, There>();
	readonly #waiting = new Map<string, Set<(there: There | undefined) => void>>();

	/** All that were asked for. */
	readonly all = (): ReadonlySet<string> => this.#asked;

	/** Has the conversation of agent `id` come alive: what it is in, once it is there; `undefined`: it doesn't come. */
	ask(id: string): Promise<There | undefined> {
		if (!this.#asked.has(id)) {
			this.#asked = new Set([...this.#asked, id]);
			this.tell();
		}
		const there = this.#there.get(id);
		if (there !== undefined) {
			return Promise.resolve(there);
		}
		const waiting = this.#waiting.get(id) ?? new Set();
		this.#waiting.set(id, waiting);
		return new Promise((resolve) => {
			waiting.add(resolve);
			setTimeout(resolve, PATIENCE);
		});
	}
	/** The conversation of agent `id` is there, in `there`; `undefined`: not any more. */
	came(id: string, there: There | undefined): void {
		if (there === undefined) {
			this.#there.delete(id);
			return;
		}
		this.#there.set(id, there);
		for (const resolve of this.#waiting.get(id) ?? []) {
			resolve(there);
		}
		this.#waiting.delete(id);
	}
	/** Nobody is with agent `id` any more. */
	leave(id: string): void {
		if (this.#asked.has(id)) {
			this.#asked = new Set([...this.#asked].filter((each) => each !== id));
			this.tell();
		}
	}
}

export const useAsked = (store: AwakeStore, id: string): boolean =>
	useSyncExternalStore(store.subscribe, () => store.all().has(id));
