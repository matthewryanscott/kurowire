// What a conversation came to when it last ended: read once and kept on this device, so a grid of many wakes no sessions.

import { nullable, obj, type SessionId, str } from "@earendil-works/pi-roam/v1";
import { plugin, slotOf, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useSyncExternalStore } from "react";
import type { End as KeptEnd } from "../ends/shape.ts";
import { type Glimpse, NO_STEP, PAST, type Past } from "../glimpses.ts";
import { useStill } from "../kurowire.ts";
import { type Block, blocksOf } from "../starts/blocks.ts";
import { startOf } from "../starts/words.ts";
import { type Status, useStatus } from "../stores/statuses.ts";

/** `of`: which end of it this was; `last`: how what it said last begins, in its own Markdown. */
type End = Past & { readonly of: string; readonly last: string };
/** So many letters of that are kept: more have no room from afar. */
const LAST = 1200;
/** One record a session. */
export const Ended = plugin("pasevin.kurowire").pageSlot<End | null>("glimpse", {
	initial: null,
	stored: {
		version: 4,
		schema: nullable(obj({ of: str(), last: str(), ...PAST })),
	},
});

/** Which end of its a session stands at: another one once it answered again, failed or was stopped. */
export function nameOf({ activity, answeredAt }: Status): string {
	if (activity === "failed" || activity === "stopped") {
		return `${activity} ${answeredAt}`;
	}
	return answeredAt === 0 ? "" : String(answeredAt);
}

/** Has what agent `id`'s work came to be known here, once that was told as `end`. */
export function useTakenOver(id: SessionId, end: KeptEnd | undefined, status: Status): void {
	const { glimpses } = useStill();
	const ended = slotOf(useHost(), Ended, id);
	const of = nameOf(status);
	useEffect(() => {
		if (end === undefined) {
			return;
		}
		const { using, ...past } = end.past;
		const said = end.rows.findLast((row) => row.kind === "said");
		const last = said === undefined ? "" : startOf(said.text, LAST);
		ended.set((before) =>
			// Asked further back than what was read: the job stays the one known.
			past.job === "" && before !== null
				? { ...before, tokens: past.tokens, cost: past.cost, of, last }
				: { ...past, using: [...using], of, last },
		);
		glimpses.forget(id);
	}, [end, of, id, ended, glimpses]);
}

/** What one knows of a conversation nobody could read. */
export const UNREAD: Past = { job: "", startedAt: 0, endedAt: 0, using: [], tokens: 0, cost: 0 };

/** How what agent `id` said last begins. `""`: that isn't known, or nothing it says is for this person to read. */
export function useLast(id: SessionId): string {
	const { statuses } = useStill();
	const [ended] = usePageSlot(Ended, id);
	return useStatus(statuses, id).main === undefined ? "" : (ended?.last ?? "");
}

/** The same in its blocks; none: that isn't known. */
export function useLastBlocks(id: SessionId): readonly Block[] {
	const last = useLast(id);
	return useMemo(() => (last === "" ? NONE : blocksOf(last)), [last]);
}
const NONE: readonly Block[] = [];

/** How what agent `id` said last begins, be it on its way or before it began to wait. */
export function useSaid(id: SessionId): string {
	const { said } = useGlimpse(id);
	const last = useLast(id);
	return useStatus(useStill().statuses, id).runs ? said : last;
}

/** What is known of agent `id` in a glance: as it is followed, else as it last ended. */
export function useGlimpse(id: SessionId): Glimpse {
	const { glimpses } = useStill();
	const [ended] = usePageSlot(Ended, id);
	const live = useSyncExternalStore(glimpses.subscribe, () => glimpses.of(id));
	return useMemo(() => glimpseFrom(live, ended), [live, ended]);
}

/** The same out of both: what is seen of it while it is followed, and what it came to as it last ended. */
export function glimpseFrom(live: Glimpse | undefined, ended: Past | null): Glimpse {
	const before: Glimpse = { ...(ended ?? UNREAD), ...NO_STEP };
	if (live === undefined) {
		return before;
	}
	// Asked further back than what was read: the job stays the one known.
	if (live.job === "") {
		const { now, stepAt, inScript, said, using } = live;
		return { ...before, now, stepAt, inScript, said, using, cost: Math.max(live.cost, before.cost) };
	}
	return live;
}
