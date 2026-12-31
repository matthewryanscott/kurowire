// What there is room for on a card as it is seen from afar, from where the view rests (`stores/levels.ts` says how much that is).

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useStill } from "../kurowire.ts";
import { type Size, useSize } from "../stores/boxes.ts";
import { type Distance, isWide, type Room, type Rows, roomOn, rowsOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";

/** What `asks` says there is room for on card `id`; `was`: what it said last. */
export function useRoom<T extends string | number | boolean>(
	id: string,
	none: T,
	asks: (size: Size, from: Distance, was: T) => T,
): T {
	const { boxes, camera } = useStill();
	const size = useSize(boxes, id);
	const was = useRef(none);
	const has = useSyncExternalStore(camera.rests.subscribe, () =>
		size === undefined ? none : asks(size, { zoom: camera.rested, letters: measures().letters }, was.current),
	);
	useLayoutEffect(() => {
		was.current = has;
	});
	return has;
}

const isWideOn = (size: Size, from: Distance, was: boolean): boolean => isWide(size, from, was);
/** Whether a name has room beside its sign on card `id`. */
export const useWide = (id: string): boolean => useRoom(id, false, isWideOn);

const roomIn = (size: Size, from: Distance): Room => roomOn(size, from);
/** How much there is room for on card `id` by how high it is. */
export const useHigh = (id: string): Room => useRoom<Room>(id, "full", roomIn);

/** What card `id` shows of `many` that it holds, with a corner as `corner` has it, and in how many lines its own name `name`. */
export function useRows(
	id: string,
	{
		corner,
		name,
		...rows
	}: {
		readonly corner: "card" | "cell";
		readonly name: string;
		readonly of: "notes" | "agents";
		readonly many: number;
	},
): Rows {
	const isNarrow = !useWide(id);
	const [named = 1, shown = 0, lines = 0, beside = 0] = useRoom(id, "1 0 0 0", (size, from) => {
		const has = rowsOn(size, from, { ...rows, corner: measures().corners[corner], name: name.length, isNarrow });
		return `${has.named} ${has.rows} ${has.lines} ${Number(has.isBeside)}`;
	})
		.split(" ")
		.map(Number);
	return { named, rows: shown, lines, isBeside: beside === 1 };
}
