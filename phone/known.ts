// Which hints for the first time somebody needs no more: it has come once, or they did by themselves what it shows. Pi keeps that for
// the person (`seen-hints.ts`), and this device has a copy.

import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { MyPreferences, readPreferenceValue } from "@earendil-works/pi-roam/v1/preferences";
import { useHeld } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useSyncExternalStore } from "react";
import { keyOf } from "../kept-key.ts";
import { Signal } from "../stores/signal.ts";
import { type Hint, SeenHints } from "./seen-hints.ts";

const KEY = keyOf("hints");

class KnownStore extends Signal {
	/** Another list with each that is new. */
	all: readonly string[] = read();

	has(hint: Hint): boolean {
		return this.all.includes(hint);
	}
	learn(hints: readonly string[]): void {
		const more = hints.filter((hint) => !this.all.includes(hint));
		if (more.length === 0) {
			return;
		}
		this.all = [...this.all, ...more];
		try {
			localStorage.setItem(KEY, JSON.stringify(this.all));
		} catch {
			// It holds until the page is loaded again.
		}
		this.tell();
	}
}
function read(): readonly string[] {
	try {
		const kept: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
		return Array.isArray(kept) ? kept.filter((each) => typeof each === "string") : [];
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
/** One has done it by oneself: the hint for it never comes. */
export const did = (hint: Hint): void => known().learn([hint]);

const CURRENT = ["current"] as const;
/** Learns what the person knows from elsewhere, and tells Pi what they learn here. Answers whether Pi has been asked by now. */
export function useKnown(): boolean {
	const hold = useHeld(MyPreferences, { key: SeenHints.name }, CURRENT);
	const current = hold.kind === "ready" ? hold.held.data.current : undefined;
	const set = hold.kind === "ready" ? hold.held.plain.set : undefined;
	const all = useSyncExternalStore(known().subscribe, () => known().all);
	useEffect(() => {
		if (current === undefined || set === undefined) {
			return;
		}
		const theirs = readPreferenceValue(SeenHints, current);
		known().learn(theirs);
		if (all.some((hint) => !theirs.includes(hint))) {
			// Where that fails this device knows it all the same, and the next page says it again.
			void set({ version: SeenHints.version, value: known().all }, BACKGROUND_CONTEXT).catch(() => undefined);
		}
	}, [current, set, all]);
	return hold.kind !== "loading";
}
