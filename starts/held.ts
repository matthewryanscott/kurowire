// What a note begins with, as its card has it from the server.

import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { type Hold, useHeld } from "@earendil-works/pi-roam/v1/web";
import { useMemo } from "react";
import { NoteStart } from "./contract.ts";

const READ = ["words"] as const;
/** What each began with as it was read last: there at once where a card comes into sight again. */
const last = new Map<ThingId, string>();

/**
 * What a card says by `hold`: until that is there what it said last (`before`), and nothing at all once somebody may not read
 * the note any more.
 */
export function wordsOf(hold: Hold<typeof NoteStart, typeof READ>, before: string | undefined): string | undefined {
	switch (hold.kind) {
		case "ready":
			return hold.held.data.words ?? before;
		case "loading":
			return before;
		default:
			return undefined;
	}
}

/** What note `thing`, held in `workspace`, begins with. `undefined`: it isn't known, or nothing is asked as `thing` is `undefined`. */
export function useStart(workspace: WorkspaceId, thing: ThingId | undefined): string | undefined {
	const params = useMemo(() => (thing === undefined ? undefined : { workspace, thing }), [workspace, thing]);
	const hold = useHeld(NoteStart, params, READ);
	if (thing === undefined) {
		return undefined;
	}
	const words = wordsOf(hold, last.get(thing));
	if (words === undefined) {
		last.delete(thing);
	} else {
		last.set(thing, words);
	}
	return words;
}
