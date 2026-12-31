// What there is room for on a card as it is seen from afar, from where the view rests (`stores/levels.ts` says how much that is).

import { useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { useStill } from "../kurowire.ts";
import { type Size, useSize } from "../stores/boxes.ts";
import { type Distance, isWide, type Room, roomOn, rowsOn } from "../stores/levels.ts";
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

/**
 * How many of `many` rows card `id` shows, with a corner as `corner` has it, and how many lines of words each; none where a name
 * has no room beside its sign, either.
 */
export function useRows(
	id: string,
	{ corner, ...rows }: { readonly corner: "card" | "cell"; readonly of: "notes" | "agents"; readonly many: number },
): { readonly rows: number; readonly lines: number } {
	const wide = useWide(id);
	const [shown, lines] = useRoom(id, "0 0", (size, from) => {
		const has = wide ? rowsOn(size, from, { ...rows, corner: measures().corners[corner] }) : { rows: 0, lines: 0 };
		return `${has.rows} ${has.lines}`;
	}).split(" ");
	return { rows: Number(shown), lines: Number(lines) };
}
