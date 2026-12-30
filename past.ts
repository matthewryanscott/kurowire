// What the page reads of a grid's past only where it is shown: all that went between the agents, and the words of a task.
// Of a grid that is long in use that is most of what there is to send.

import { BACKGROUND_CONTEXT } from "@earendil-works/pi-roam/v1";
import { useThing } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useState } from "react";
import { GridKind } from "./contract.ts";
import { useKurowire } from "./kurowire.ts";
import type { TaskLine, TaskWords, Traffic } from "./shapes.ts";

const PAST = ["past"] as const;
const NOTHING = [] as const;

/** What went between the agents, the oldest first; `undefined` until it is there. */
export function usePast(): readonly Traffic[] | undefined {
	const { grid, workspace } = useKurowire();
	const hold = useThing(GridKind, workspace, grid as never, PAST);
	return hold.kind === "ready" ? hold.held.data.past : undefined;
}

/** What `task` is and what came of it, read again once it is over; `undefined` until it is there, `null`: it can't be read. */
export function useTaskWords(task: Pick<TaskLine, "id" | "state"> | undefined): TaskWords | null | undefined {
	const { grid, workspace } = useKurowire();
	const hold = useThing(GridKind, workspace, grid as never, NOTHING);
	const read = hold.kind === "ready" ? hold.held.can.read : undefined;
	const [words, setWords] = useState<TaskWords | null>();
	const { id, state } = task ?? {};
	// biome-ignore lint/correctness/useExhaustiveDependencies: with another state there is something else to read.
	useEffect(() => {
		if (read === undefined || id === undefined) {
			return;
		}
		let isOver = false;
		const look = async () => {
			const said = await read.readTask({ id }, BACKGROUND_CONTEXT).catch(() => null);
			if (!isOver) {
				setWords(said);
			}
		};
		void look();
		return () => {
			isOver = true;
		};
	}, [read, id, state]);
	return words;
}
