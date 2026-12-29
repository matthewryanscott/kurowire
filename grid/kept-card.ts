// The card one writes in while an operator shows one something else. It is drawn on wherever the view goes, so the caret
// stays in its field: what is typed is never lost, nor taken for the grid's own keys. The first letter brings one back to it.

import { useEffect, useLayoutEffect, useRef } from "react";
import { isLookedAt } from "../geometry.ts";
import { writes } from "../writing.ts";
import { isCaretAwaited } from "./caret.ts";
import type { Scene } from "./scene.ts";

/** The card, the cell or the group with the field one writes in; `undefined`: one writes in none. */
export function caretIn(): string | undefined {
	const at = writes() ? document.activeElement : null;
	const cell = at?.closest<HTMLElement>("[data-kurowire-cell]")?.dataset.kurowireCell;
	const group = at?.closest<HTMLElement>("[data-kurowire-group]")?.dataset.kurowireGroup;
	return cell ?? group ?? at?.closest<HTMLElement>("[data-kurowire-card]")?.dataset.kurowireCard;
}

/** Lets go of the card `kept` once the caret is elsewhere, and does `onTyped` when something is typed in it out of sight. */
export function useKeptCard(kept: string | undefined, { boxes, camera, setKept }: Scene, onTyped: () => void): void {
	const typed = useRef(onTyped);
	useLayoutEffect(() => {
		typed.current = onTyped;
	});
	useEffect(() => {
		if (kept === undefined) {
			return;
		}
		const onInput = () => {
			const box = boxes.of(kept);
			if (caretIn() === kept && !(box !== undefined && isLookedAt(box, camera.view()))) {
				typed.current();
			}
		};
		// A card that is drawn may take the focus, and has given it back a moment later (`focus.ts`).
		const onLeave = () =>
			requestAnimationFrame(() => {
				if (caretIn() !== kept && !isCaretAwaited()) {
					setKept((now) => (now === kept ? undefined : now));
				}
			});
		document.addEventListener("beforeinput", onInput, true);
		document.addEventListener("focusout", onLeave, true);
		return () => {
			document.removeEventListener("beforeinput", onInput, true);
			document.removeEventListener("focusout", onLeave, true);
		};
	}, [kept, boxes, camera, setKept]);
}
