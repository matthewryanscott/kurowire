// How every agent does. What changes in one go is told once: to who follows an agent that does something else now, and to
// who follows all of them. So with hundreds one of them is one card's matter, and as a grid opens each isn't told to all.

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { keyOf } from "../kept-key.ts";
import type { ByPi } from "../questions/by-pi.ts";
import { Bell } from "./bell.ts";
import { Signal } from "./signal.ts";

/** How an agent stands: as its session does, and whether its answer was seen. */
export type Standing = "working" | "needs-you" | "failed" | "stopped" | "answered" | "idle" | "new";

export interface Status {
	readonly activity: Standing;
	/** Whether a run of its goes on, one that waits for a person's yes too. */
	readonly runs: boolean;
	/** Why its last run failed, as its session says it. */
	readonly reason: string;
	/** Since when it works. */
	readonly since: number;
	readonly answeredAt: number;
	/** When it was last asked for something, or last answered. */
	readonly touchedAt: number;
	/** When it was asked for what it is at, as far as this page saw; 0: it isn't at work. */
	readonly begunAt: number;
	/** Its main conversation, once its session said. */
	readonly main: string | undefined;
	/** What it asks this person by Pi's own way and waits for; `undefined`: nothing. */
	readonly asks: ByPi | undefined;
}

const UNKNOWN: Status = {
	activity: "new",
	runs: false,
	reason: "",
	since: 0,
	answeredAt: 0,
	touchedAt: 0,
	begunAt: 0,
	main: undefined,
	asks: undefined,
};
const NOBODY: ReadonlyMap<string, ByPi> = new Map();
const isSame = (one: ByPi | undefined, other: ByPi | undefined): boolean =>
	one?.words === other?.words &&
	one?.rows.map(({ entry }) => entry).join() === other?.rows.map(({ entry }) => entry).join();

/** What each agent does, as its session's row says it, and which answers this person has seen. */
export class StatusStore extends Signal {
	readonly #statuses = new Map<string, Status>();
	readonly #ones = new Map<string, Bell>();
	/** Who does something else now, and wasn't told of yet. */
	readonly #changed = new Set<string>();
	/** Who asks by Pi's own way, and what. */
	#asks = NOBODY;
	/** Changes with every change. */
	version = 0;

	of(id: string): Status {
		return this.#statuses.get(id) ?? UNKNOWN;
	}

	/** Told as agent `id` does something else. */
	one(id: string): Pick<Signal, "subscribe"> {
		const bell = this.#ones.get(id) ?? new Bell();
		this.#ones.set(id, bell);
		return bell;
	}

	/** Whether agent `id`'s session said how it stands yet. */
	knows(id: string): boolean {
		return this.#statuses.has(id);
	}

	set(
		id: string,
		next: Omit<Status, "activity" | "asks" | "begunAt" | "since"> & { readonly run: Exclude<Standing, "answered"> },
	): void {
		const before = this.of(id);
		const { run, ...rest } = next;
		const activity = run === "idle" && next.answeredAt > seenAt(id, next.answeredAt) ? "answered" : run;
		const goesOn = before.activity === "working" ? before.since : Date.now();
		const since = activity === "working" ? goesOn : 0;
		const atWork = activity === "working" || activity === "needs-you";
		// Told something meanwhile, it is at the same thing still; once it answered, at the next.
		const began = before.begunAt > rest.answeredAt ? before.begunAt : rest.touchedAt;
		const begunAt = atWork ? began : 0;
		if (
			before.activity === activity &&
			before.runs === rest.runs &&
			before.reason === rest.reason &&
			before.answeredAt === rest.answeredAt &&
			before.touchedAt === rest.touchedAt &&
			before.main === rest.main &&
			this.#statuses.has(id)
		) {
			return;
		}
		this.#put(id, { ...rest, activity, begunAt, since, asks: this.#asks.get(id) });
	}

	/** Says who asks by Pi's own way, and what: all of them. */
	asked(asks: ReadonlyMap<string, ByPi>): void {
		this.#asks = asks;
		for (const [id, status] of this.#statuses) {
			const now = asks.get(id);
			if (!isSame(status.asks, now)) {
				this.#put(id, { ...status, asks: now });
			}
		}
	}

	/** The person looks at agent `id`'s answer of `answeredAt`; its session's row may say only later that there is one. */
	seen(id: string, answeredAt: number): void {
		remember(id, Math.max(answeredAt, seenAt(id, answeredAt)));
		const status = this.of(id);
		if (status.activity !== "answered" || status.answeredAt > answeredAt) {
			return;
		}
		this.#put(id, { ...status, activity: "idle" });
	}

	#put(id: string, status: Status): void {
		this.#statuses.set(id, status);
		if (this.#changed.size === 0) {
			queueMicrotask(this.#sayAll);
		}
		this.#changed.add(id);
	}

	readonly #sayAll = (): void => {
		const those = [...this.#changed];
		this.#changed.clear();
		this.version += 1;
		for (const id of those) {
			this.#ones.get(id)?.ring();
		}
		this.tell();
	};
}

const SEEN = keyOf("seen.");

/** The newest answer of agent `id` this person saw; one never met before starts seen, so old ones raise nothing. */
function seenAt(id: string, now: number): number {
	try {
		const kept = localStorage.getItem(SEEN + id);
		if (kept !== null) {
			return Number(kept);
		}
	} catch {
		return now;
	}
	remember(id, now);
	return now;
}

function remember(id: string, at: number): void {
	try {
		localStorage.setItem(SEEN + id, String(at));
	} catch {
		// Only the mark is lost.
	}
}

export function useStatus(store: StatusStore, id: string): Status {
	const one = useMemo(() => store.one(id), [store, id]);
	return useSyncExternalStore(
		one.subscribe,
		useCallback(() => store.of(id), [store, id]),
	);
}

export const useStatuses = (store: StatusStore) => useSyncExternalStore(store.subscribe, () => store.version);
