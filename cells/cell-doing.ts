// How a cell does, as one.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { useMemo, useSyncExternalStore } from "react";
import { type Pill, pillOf } from "../glance/pill.tsx";
import { isPartly } from "../glance/plans.ts";
import { type Doing, doing, useStill } from "../kurowire.ts";
import { listenTo } from "../stores/signal.ts";

/** What most asks for a look comes first: it is how the cell does. */
const URGENCY: readonly Doing["tone"][] = ["needs", "failed", "working", "waiting", "answered", "stopped", "idle"];

export interface CellDoing {
	/** Its most urgent agent's. */
	readonly tone: Doing["tone"];
	readonly running: readonly SessionId[];
	/** Whether any of them ever answered. */
	readonly answered: boolean;
	/** Whether one that rests is through with a part of its plan only. */
	readonly partly: boolean;
}

export function useCellDoing(ids: readonly string[]): CellDoing {
	const { now, statuses } = useStill();
	const key = ids.join();
	const subscribe = useMemo(() => listenTo([now, statuses]), [now, statuses]);
	// As one text, which is the same while nothing of it changed.
	const said = useSyncExternalStore(subscribe, () => {
		const all = key
			.split(",")
			.filter(Boolean)
			.map((id) => ({ id, tone: doing({ data: now.value.data, statuses }, id).tone }));
		const isMore = now.value.data.agents.some(({ id, plan }) => isPartly(plan) && all.some((one) => one.id === id));
		const tone = URGENCY.find((each) => all.some((one) => one.tone === each)) ?? "idle";
		const answered = all.some(({ id }) => statuses.of(id).answeredAt > 0) ? "answered" : "";
		return [
			tone,
			answered,
			isMore ? "partly" : "",
			all.flatMap((one) => (one.tone === "working" ? one.id : [])).join(),
		].join(" ");
	});
	return useMemo(() => {
		const [tone, answered, partly, running] = said.split(" ") as [Doing["tone"], string, string, string];
		return {
			tone,
			answered: answered !== "",
			partly: partly !== "",
			running: running.split(",").filter(Boolean) as SessionId[],
		};
	}, [said]);
}

/** The pill of a cell of `size` agents: where several could be at it, it says how many are. */
export function cellPill({ tone, answered, partly, running }: CellDoing, size: number): Pill {
	const pill = pillOf(tone, answered, partly);
	return tone === "working" && size > 1 ? { ...pill, word: `${running.length} running` } : pill;
}

/** Agents `ids`, those first who need one or failed, then who is at work, then the others: else each stays where it was. */
export function useByUrgency(ids: readonly string[]): readonly string[] {
	const { now, statuses } = useStill();
	const subscribe = useMemo(() => listenTo([now, statuses]), [now, statuses]);
	const said = useSyncExternalStore(subscribe, () => {
		const { data } = now.value;
		const rank = new Map(ids.map((id) => [id, URGENCY.indexOf(doing({ data, statuses }, id).tone)]));
		return [...ids].sort((one, other) => (rank.get(one) ?? 0) - (rank.get(other) ?? 0)).join();
	});
	return useMemo(() => said.split(",").filter(Boolean), [said]);
}
