// What there is room for on a card as it is seen from afar, from where the view rests (`stores/levels.ts` says how much that is).

import { useState } from "react";
import { useStill } from "../kurowire.ts";
import { type Size, useSize } from "../stores/boxes.ts";
import { type Distance, isWide, nameOn, type Room, type Rows, roomOn, rowsOn } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { useLaidFrom } from "../stores/sight.ts";

/** What `asks` says there is room for on card `id`; `was`: what it said last. */
export function useRoom<T extends string | number | boolean>(
	id: string,
	none: T,
	asks: (size: Size, from: Distance, was: T) => T,
): T {
	const { boxes, sight } = useStill();
	const size = useSize(boxes, id);
	const zoom = useLaidFrom(sight, id);
	const [was, setWas] = useState(none);
	const has = size === undefined ? none : asks(size, { zoom, letters: measures().letters }, was);
	if (has !== was) {
		setWas(has);
	}
	return has;
}

const isWideOn = (size: Size, from: Distance, was: boolean): boolean => isWide(size, from, was);
/** Whether a name has room beside its sign on card `id`. */
export const useWide = (id: string): boolean => useRoom(id, false, isWideOn);

/** How `name` stands on card `id`: its words, and how much smaller than the others' its letters are for the longest of them. */
export function useName(
	id: string,
	name: string,
	corner: "card" | "cell",
	how: Parameters<typeof nameOn>[2]["how"],
): { readonly by: number; readonly words: string } {
	const has = useRoom(id, `1 ${name}`, (size, from) =>
		nameOn(size, from, { corner: measures().corners[corner], name, how }),
	);
	const end = has.indexOf(" ");
	return { by: Number(has.slice(0, end)), words: has.slice(end + 1) };
}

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
	const [named = 1, shown = 0, lines = 0, beside = 0, counted = 1] = useRoom(id, "1 0 0 0 1", (size, from) => {
		const has = rowsOn(size, from, { ...rows, corner: measures().corners[corner], name, isNarrow });
		return `${has.named} ${has.rows} ${has.lines} ${Number(has.isBeside)} ${Number(has.isCounted)}`;
	})
		.split(" ")
		.map(Number);
	return { named, rows: shown, lines, isBeside: beside === 1, isCounted: counted === 1 };
}
