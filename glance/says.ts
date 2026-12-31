// What an agent says of itself in a few words, for where there is no room for its conversation: on a phone, and in a cell's rows.

import { type Doing, roleOf } from "../kurowire.ts";
import { useAsking } from "../questions/here.tsx";
import type { Agent } from "../shapes.ts";
import { firstOf } from "../starts/blocks.ts";
import { useGlimpse, useLastBlocks } from "./ended.ts";
import { pillOf } from "./pill.tsx";

/** Those that say something beyond the word for how it does. */
const TELLING: ReadonlySet<Doing["tone"]> = new Set(["waiting", "failed"]);

/** What it does this minute, or asks; else how it does. */
export function useSays({ id }: Pick<Agent, "id">, { tone, words }: Doing): string {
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

/** Those that are through, or didn't begin: what they said last says more than that. */
const RESTS: ReadonlySet<Doing["tone"]> = new Set(["answered", "idle", "stopped"]);
export const rests = ({ tone }: Doing): boolean => RESTS.has(tone);

/** The same for one in a cell, beside its name and a sign of how it does: what it does, asks or waits on, else what it said last. */
export function useSaysInRow(agent: Agent, does: Doing): string {
	const says = useSays(agent, does);
	const last = useLastBlocks(agent.id);
	return rests(does) ? firstOf(last) || roleOf(agent) : says;
}
