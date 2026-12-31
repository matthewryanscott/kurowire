// A card seen from afar opens large by a double click. From half the grid's own size on its first press already has it say what
// it holds: what came there under the pointer isn't meant by the second.

import { useEffect } from "react";
import { SLACK } from "./gestures.ts";
import type { Scene } from "./scene.ts";

/** Within so many milliseconds a second press at the same place is one of a double click. */
const TWICE = 500;
/** What has presses of its own from afar: a second one there is another. */
const PRESSED = "button, label, a";

interface Pressed {
	readonly id: string;
	/** What a double click there opens large: the card, or the note whose row it is in a group. */
	readonly opens: string | undefined;
}
/** The card at `target`; `undefined`: there is none, or something that is pressed for itself. */
function cardAt(target: EventTarget | null): Pressed | undefined {
	const at = target instanceof Element && target.closest(PRESSED) === null ? target : null;
	const { kurowireCell, kurowireGroup, kurowireCard } =
		at?.closest<HTMLElement>("[data-kurowire-card], [data-kurowire-cell], [data-kurowire-group]")?.dataset ?? {};
	const id = kurowireCell ?? kurowireGroup ?? kurowireCard;
	const row = kurowireGroup === undefined ? undefined : at?.closest<HTMLElement>("[data-row]")?.dataset.row;
	return id === undefined ? undefined : { id, opens: row ?? kurowireCard };
}

/** Has the second press on a card that came near by the first be one on the card, whatever is there now. */
export function useSecondPress({ setFocused, sight, stage }: Scene): void {
	useEffect(() => {
		const on = stage.current;
		if (on === null) {
			return;
		}
		/** The last press on a card seen from afar. */
		let first: (Pressed & { readonly x: number; readonly y: number; readonly at: number }) | undefined;
		/** Until when what comes of a press is one of the second. */
		let until = 0;
		const onDown = (event: PointerEvent) => {
			const { clientX: x, clientY: y, target, timeStamp: at } = event;
			const isSecond =
				first !== undefined &&
				at - first.at < TWICE &&
				Math.hypot(x - first.x, y - first.y) < SLACK &&
				sight.of(first.id).level === "near";
			until = isSecond ? at + TWICE : 0;
			if (isSecond) {
				event.stopPropagation();
				return;
			}
			const card = cardAt(target);
			first = card === undefined || sight.of(card.id).level === "near" ? undefined : { ...card, x, y, at };
		};
		const onRest = (event: MouseEvent) => {
			// One made by the keys is no press.
			if (event.timeStamp > until || event.detail === 0) {
				return;
			}
			event.preventDefault();
			event.stopPropagation();
			if (event.type === "dblclick" && first?.opens !== undefined) {
				setFocused(first.opens);
			}
		};
		const rest = ["mousedown", "click", "dblclick"] as const;
		on.addEventListener("pointerdown", onDown, true);
		for (const kind of rest) {
			on.addEventListener(kind, onRest, true);
		}
		return () => {
			on.removeEventListener("pointerdown", onDown, true);
			for (const kind of rest) {
				on.removeEventListener(kind, onRest, true);
			}
		};
	}, [setFocused, sight, stage]);
}
