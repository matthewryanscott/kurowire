// What becomes of what runs in the background as its agents are stopped, removed, merged or closed: it goes on, unless it
// is ended along.

import type { ReactNode } from "react";
import { Toggle } from "../dialogs/frame.tsx";
import type { Edit } from "../kurowire.ts";
import { firstOf } from "../words.ts";
import { useRunning } from "./book.ts";

/** A line for what runs of agents `ids`, and a switch to end that too; `also`: whether it is on. */
export function RunEnds({
	ids,
	also,
	onAlso,
	lost = "",
}: {
	readonly ids: readonly string[];
	readonly also: boolean;
	readonly onAlso: (also: boolean) => void;
	/** What it goes on without. */
	readonly lost?: string;
}): ReactNode {
	const running = useRunning(ids);
	if (running.length === 0) {
		return null;
	}
	const one = running.length === 1;
	const names = firstOf(running.map(({ name }) => name));
	return (
		<div data-kurowire-run-ends="">
			<p>
				{names} {one ? "runs" : "run"} in the background
				{also
					? ` and ${one ? "ends" : "end"} too.`
					: `, and ${one ? "goes" : "go"} on${lost === "" ? "" : ` ${lost}`}.`}
			</p>
			<Toggle checked={also} label={one ? "End it too" : "End them too"} name="runs" onChange={onAlso} />
		</div>
	);
}

/** Ends all that runs of agents `ids`. */
export function useEndRuns(ids: readonly string[]) {
	const running = useRunning(ids);
	return async (edit: Edit, ctx: Parameters<Edit["stopRuns"]>[1]) => {
		if (running.length > 0) {
			await edit.stopRuns({ ids: running.map(({ run }) => run.id) }, ctx);
		}
	};
}
