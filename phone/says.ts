// What a phone says of an agent in a few words: on its card, in the bar, and to who has the page read out.

import { useGlimpse } from "../glance/ended.ts";
import { pillOf } from "../glance/pill.tsx";
import { type Doing, roleOf } from "../kurowire.ts";
import { useAsking } from "../questions/here.tsx";
import type { Agent } from "../shapes.ts";

/** Those that say something beyond the word for how it does. */
const TELLING: ReadonlySet<Doing["tone"]> = new Set(["waiting", "failed"]);

/** What it does this minute, or asks; else how it does. */
export function useSays({ id }: Agent, { tone, words }: Doing): string {
	const { now } = useGlimpse(id);
	const asking = useAsking(id);
	if (tone === "needs") {
		return asking?.words ?? words;
	}
	return tone === "working" ? now || words : words;
}

/** What it waits on or why it failed; else how it does, and what it is. */
export const saysOf = (agent: Agent, { tone, words }: Doing): string =>
	TELLING.has(tone) ? words : `${tone === "idle" ? words : pillOf(tone, true).word} · ${roleOf(agent)}`;
