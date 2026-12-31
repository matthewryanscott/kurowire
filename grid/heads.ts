// A card's head is there to drag it by, all of it: what can be pressed in it too. A press on such a thing is one for as long
// as the pointer stays there; once it goes on, it carries the card.

import { useEffect } from "react";
import type { Grab } from "../kurowire.ts";
import { SLACK } from "./gestures.ts";
import type { Pointer } from "./pointer.ts";
import type { Scene } from "./scene.ts";

const HEADS =
	"[data-kurowire-head], [data-kurowire-cell-head], [data-kurowire-group-head], [data-kurowire-open-note] > header, [data-kurowire-answers]";
/** What does something when it is pressed. A name in a head leaves the press to that already. */
const PRESSED = "button:not([data-kurowire-drags]), a, label";

/** What the head around `target` moves; `undefined`: it is in none, or on nothing there that is pressed. */
function heldBy(target: EventTarget | null): { readonly grab: Grab; readonly opens: boolean } | undefined {
	const thing = target instanceof Element ? target.closest(PRESSED) : null;
	const head = thing?.closest(HEADS);
	const item = head?.closest<HTMLElement>("[data-kurowire-group], [data-kurowire-cell]") ?? undefined;
	const card = head?.closest<HTMLElement>("[data-kurowire-card]") ?? undefined;
	const id = item?.dataset.kurowireGroup ?? item?.dataset.kurowireCell ?? card?.dataset.kurowireCard;
	return thing === null || id === undefined
		? undefined
		: { grab: { kind: "move", id }, opens: thing.hasAttribute("aria-haspopup") };
}

/** Has every card follow who takes it by something in its head that can be pressed. A finger holds it first, wherever. */
export function useHeads({ stage }: Scene, pointer: Pointer): void {
	useEffect(() => {
		const on = stage.current;
		if (on === null) {
			return;
		}
		let held: (NonNullable<ReturnType<typeof heldBy>> & { readonly from: PointerEvent }) | undefined;
		const onDown = (event: PointerEvent) => {
			const isPlain = event.button === 0 && !event.shiftKey && event.pointerType !== "touch";
			const found = isPlain && !pointer.busy ? heldBy(event.target) : undefined;
			held = found && { ...found, from: event };
			// A menu opens as the button goes down. This one waits for the click: it may be a drag.
			if (held?.opens === true) {
				event.stopPropagation();
			}
		};
		const onMouse = (event: MouseEvent) => {
			if (held?.opens === true) {
				event.stopPropagation();
			}
		};
		const onMove = (event: PointerEvent) => {
			if (held === undefined || event.pointerId !== held.from.pointerId) {
				return;
			}
			const { from, grab } = held;
			if (Math.hypot(event.clientX - from.clientX, event.clientY - from.clientY) >= SLACK) {
				held = undefined;
				pointer.carry(grab, from);
			}
		};
		const onEnd = () => {
			held = undefined;
		};
		on.addEventListener("pointerdown", onDown, true);
		on.addEventListener("mousedown", onMouse, true);
		globalThis.addEventListener("pointermove", onMove, true);
		globalThis.addEventListener("pointerup", onEnd, true);
		globalThis.addEventListener("pointercancel", onEnd, true);
		return () => {
			on.removeEventListener("pointerdown", onDown, true);
			on.removeEventListener("mousedown", onMouse, true);
			globalThis.removeEventListener("pointermove", onMove, true);
			globalThis.removeEventListener("pointerup", onEnd, true);
			globalThis.removeEventListener("pointercancel", onEnd, true);
		};
	}, [stage, pointer]);
}
