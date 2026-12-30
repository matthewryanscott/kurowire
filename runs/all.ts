// All that runs on the grid at once: who is at work, what goes on behind them, and the way to end every run.

import { useState } from "react";
import { doing, useKurowire } from "../kurowire.ts";
import { useStatuses } from "../stores/statuses.ts";
import { useEndRuns } from "./ends.tsx";

export function useAllRuns() {
	const kurowire = useKurowire();
	const { acts, data, statuses } = kurowire;
	useStatuses(statuses);
	const working = data.agents.filter(({ id }) => doing(kurowire, id).tone === "working");
	const everybody = data.runs.map(({ session }) => session);
	// It is there to end everything: what goes on behind them too.
	const [also, setAlso] = useState(true);
	const endRuns = useEndRuns(everybody);
	return {
		working,
		/** Whose runs in the background there are. */
		everybody,
		/** Whether those end too. */
		also,
		setAlso,
		/** Whether there is nothing to end, as it is set. */
		isNothing: working.length === 0 && !also,
		end: () =>
			void acts.run(async (edit, ctx) => {
				await (working.length === 0 ? undefined : edit.stop({ ids: working.map(({ id }) => id) }, ctx));
				await (also ? endRuns(edit, ctx) : undefined);
			}, "Every run ended"),
	};
}
