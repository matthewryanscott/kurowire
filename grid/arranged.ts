// What operators arranged on the grid, on the person's own way back: each is a step to undo as their own are, with a word
// on who did it. What came while they were elsewhere is, too, once they are here again.

import { useEffect, useRef } from "react";
import { putBackTo } from "../board/arranging.ts";
import { cellBox, loosePins } from "../board/spots.ts";
import { keyOf } from "../kept-key.ts";
import type { Data } from "../kurowire.ts";
import type { Arranged } from "../shapes.ts";
import type { Step } from "../stores/undo.ts";
import { run, type Scene } from "./scene.ts";
import type { Steps } from "./steps.ts";

/** When the newest arrangement on grid `grid` was made that this device has shown. */
const seenKey = (grid: string) => keyOf(`arranged.${grid}`);

export function useArranged(grid: string, { arranged }: Data, scene: Scene, { step }: Steps): void {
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
		const { data, edit } = scene.now();
		for (const each of fresh) {
			const where = data.sectors.find(({ id }) => id === each.sector)?.name ?? "a sector";
			// Not how many cards: it may go on.
			const words = `${each.by} arranged cards in ${where}`;
			if (edit === undefined) {
				scene.say(words);
			} else {
				void step(
					stepOf(scene, each),
					() => words,
					async () => true,
				);
			}
		}
	}, [grid, arranged, scene, step]);
}

/** Where each card is now, as the grid has it. */
const cardsOf = ({ agents, cells, groups, pins }: Data) => [
	...agents.filter(({ cell }) => cell === null),
	...loosePins({ pins, groups }),
	...groups,
	...cells.map((cell) => ({ id: cell.id, ...cellBox({ agents }, cell) })),
];

/** What an operator arranged as a step to take back: with all it went on with since. */
function stepOf(scene: Scene, first: Arranged): Step {
	const { now } = scene;
	let known: Arranged = first;
	const latest = () => {
		known = now().data.arranged.find(({ id }) => id === first.id) ?? known;
		return known;
	};
	/** Where its cards go to be on one side of it again, as far as they stand on the other still. */
	const boxesTo = (side: "from" | "to") => {
		const { from, to } = latest();
		return putBackTo(side === "from" ? { from: to, to: from } : { from, to }, cardsOf(now().data));
	};
	const put = (side: "from" | "to") => run(scene, (edit, ctx) => edit.place({ boxes: boxesTo(side) }, ctx));
	return {
		label: `${first.by}'s arrangement`,
		on: () => latest().to.map(({ id }) => `at ${id}`),
		undo: () => put("from"),
		redo: () => put("to"),
		isOver: (way) => boxesTo(way === "undo" ? "from" : "to").length === 0,
	};
}
