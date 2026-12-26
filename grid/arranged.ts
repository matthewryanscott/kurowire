// What operators arranged on the grid, on the person's own way back: each is a step to undo as their own are, with a word
// on who did it. What came while they were elsewhere is, too, once they are here again.

import { useEffect, useRef } from "react";
import { putBackTo } from "../board/arranging.ts";
import { cellBox } from "../board/spots.ts";
import { keyOf } from "../kept.ts";
import type { Data } from "../kurowire.ts";
import type { Arranged } from "../shapes.ts";
import { run, type Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";

/** When the newest arrangement on grid `grid` was made that this device has shown. */
const seenKey = (grid: string) => keyOf(`arranged.${grid}`);

export function useArranged(grid: string, { arranged }: Data, scene: Scene, { undoable }: Steps): void {
	/** From when on it is news to this page: what came before was seen here, or before anyone looked at the grid here. */
	const since = useRef<number>(undefined);
	/** What is a step already. What an operator goes on arranging at one go stays the same one. */
	const known = useRef<ReadonlySet<string>>(new Set());
	useEffect(() => {
		const newest = arranged.at(-1)?.at ?? 0;
		since.current ??= Number(localStorage.getItem(seenKey(grid)) ?? newest);
		const from = since.current;
		const fresh = arranged.filter(({ id, at }) => at > from && !known.current.has(id));
		known.current = new Set(arranged.map(({ id }) => id));
		localStorage.setItem(seenKey(grid), String(newest));
		const last = fresh.at(-1);
		if (last === undefined) {
			return;
		}
		const { data, edit } = scene.now();
		if (edit !== undefined) {
			for (const each of fresh) {
				addStep(scene, each);
			}
		}
		const where = data.sectors.find(({ id }) => id === last.sector)?.name ?? "a sector";
		// Not how many: it may go on.
		scene.say(`${last.by} arranged cards in ${where}`, edit === undefined ? {} : undoable);
	}, [grid, arranged, scene, undoable]);
}

/** Where each card is now, as the grid has it. */
const cardsOf = ({ agents, cells, pins }: Data) => [
	...agents.filter(({ cell }) => cell === null),
	...pins,
	...cells.map((cell) => ({ id: cell.id, ...cellBox({ agents }, cell) })),
];

/** Makes `first`, which an operator arranged, a step to take back: with all it went on with since. */
function addStep(scene: Scene, first: Arranged): void {
	const { history, now } = scene;
	let latest: Arranged = first;
	/** Where its cards go to be on one side of it again, as far as they stand on the other still. */
	const boxesTo = (side: "from" | "to") => {
		const { data } = now();
		latest = data.arranged.find(({ id }) => id === first.id) ?? latest;
		const { from, to } = latest;
		return putBackTo(side === "from" ? { from: to, to: from } : { from, to }, cardsOf(data));
	};
	const put = (side: "from" | "to") => run(scene, (edit, ctx) => edit.place({ boxes: boxesTo(side) }, ctx));
	void history.do(
		{
			label: `${first.by}'s arrangement`,
			undo: () => put("from"),
			redo: () => put("to"),
			isOver: (way) => boxesTo(way === "undo" ? "from" : "to").length === 0,
		},
		async () => true,
	);
}
