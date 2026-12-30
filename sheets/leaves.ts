// How a sheet comes and goes. It comes as Elanor's drawer does. It goes in many ways, by what was pressed in it, by another
// that takes its place or by the phone's way back, and React has let go of it by then. So what it was made of is put back
// for as long as it takes to go down, where nothing can be pressed any more.

import { type RefObject, useLayoutEffect, useState } from "react";

/** The phone shows a page going away as a finger draws it back from the edge: then it isn't shown twice. */
const DRAWN_BACK = 100;
let drawnBack = Number.NEGATIVE_INFINITY;
if (typeof addEventListener === "function") {
	addEventListener("popstate", ({ hasUAVisualTransition }) => {
		if (hasUAVisualTransition) {
			drawnBack = performance.now();
		}
	});
}

const SECOND = 1000;
/** The first of a style's times, in milliseconds. */
const msOf = (times: string): number => Number.parseFloat(times) * SECOND || 0;
const CURVE = /^[^(,]+(?:\([^)]*\))?/u;
/** The first of its curves. */
const curveOf = (curves: string): string => CURVE.exec(curves)?.[0] ?? "ease-out";

/** Has `sheet` go down by itself from where it is, and what lies behind it clear up. */
function goDown(sheet: HTMLElement): void {
	const view = sheet.parentElement;
	const behind = view?.previousElementSibling;
	const { transform, transitionDuration, transitionTimingFunction } = getComputedStyle(sheet);
	const duration = msOf(transitionDuration);
	// Somebody who wants less motion has none here either.
	if (view === null || duration === 0 || performance.now() - drawnBack < DRAWN_BACK) {
		return;
	}
	const rest = document.createElement("div");
	rest.inert = true;
	delete sheet.dataset.kurowireDialog;
	const from = transform === "none" ? "translateY(0)" : transform;
	// Once React is through with it, and before the page is painted.
	queueMicrotask(() => {
		if (behind instanceof HTMLElement) {
			rest.append(behind);
			behind.animate(
				{ opacity: [getComputedStyle(behind).opacity, "0"] },
				{ duration: duration / 2, fill: "forwards" },
			);
		}
		rest.append(view);
		document.body.append(rest);
		const going = sheet.animate(
			{ transform: [from, "translateY(100%)"] },
			{ duration, easing: curveOf(transitionTimingFunction), fill: "forwards" },
		);
		const gone = () => rest.remove();
		going.finished.then(gone, gone);
	});
}

/** Whether `sheet` is open: from the moment it is there, so that it is seen coming. Going, it is seen too. */
export function useLeaves(sheet: RefObject<HTMLElement | null>): boolean {
	const [isOpen, setOpen] = useState(false);
	useLayoutEffect(() => {
		// The drawer moves only as it is opened, not one that is open from the start. Nothing is painted before that.
		queueMicrotask(() => setOpen(true));
		return () => {
			if (sheet.current !== null) {
				goDown(sheet.current);
			}
		};
	}, [sheet]);
	return isOpen;
}
