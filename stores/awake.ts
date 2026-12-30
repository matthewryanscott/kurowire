// Whose conversation somebody asked for on this page: they are about to write to it, opened something in it, or read along
// while the agent works. Such a conversation is thousands of elements, and Pi runs its agent's process for it, so there are a
// few at most. Every other card shows the end of it as still text (`cards/still.tsx`).

import { useSyncExternalStore } from "react";
import { Signal } from "./signal.ts";

/** How long one waits for a conversation: its agent's process may only now be started. */
export const PATIENCE = 8000;

/** A conversation's own element. */
type There = HTMLElement;

/** The most of them. */
export const MOST = { desk: 3, phone: 1 };

export class AwakeStore extends Signal {
	/** The one asked for last at the end. */
	#asked: ReadonlySet<string> = new Set();
	#most = MOST.desk;
	/** Those that are alive and seen. */
	readonly #there = new Map<string, There>();
	readonly #waiting = new Map<string, Set<(there: There | undefined) => void>>();

	/** All that were asked for. */
	readonly all = (): ReadonlySet<string> => this.#asked;

	/** How many there are at most: of more, those asked for longest ago go. */
	readonly allow = (most: number): void => {
		this.#most = most;
		this.#take([...this.#asked]);
	};

	/** Has the conversation of agent `id` come alive: what it is in, once it is there; `undefined`: it doesn't come. */
	ask(id: string): Promise<There | undefined> {
		this.#take([...[...this.#asked].filter((each) => each !== id), id]);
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
		this.#take([...this.#asked].filter((each) => each !== id));
	}
	#take(all: readonly string[]): void {
		const next = all.slice(-this.#most);
		if (next.join() !== [...this.#asked].join()) {
			this.#asked = new Set(next);
			this.tell();
		}
	}
}

export const useAsked = (store: AwakeStore, id: string): boolean =>
	useSyncExternalStore(store.subscribe, () => store.all().has(id));
