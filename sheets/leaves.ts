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
	const from = transform === "none" ? "translateY(0)" : transform;
	const opacity = behind instanceof HTMLElement ? getComputedStyle(behind).opacity : "1";
	/** How far what is in it was scrolled: put somewhere else, it forgets that. */
	const scrolled = [...sheet.children].map((part) => [part, part.scrollTop] as const).filter(([, top]) => top > 0);
	const trims = [...sheet.querySelectorAll<HTMLElement>("[data-kurowire-long]")].map(trimOf);
	// All of it is read by now: after a change each look at the page has it styled anew. The rest once React is through with
	// it, and before the page is painted.
	queueMicrotask(() => {
		const rest = document.createElement("div");
		rest.inert = true;
		delete sheet.dataset.kurowireDialog;
		for (const trim of trims) {
			trim();
		}
		if (behind instanceof HTMLElement) {
			rest.append(behind);
			behind.animate({ opacity: [opacity, "0"] }, { duration: duration / 2, fill: "forwards" });
		}
		rest.append(view);
		document.body.append(rest);
		for (const [part, top] of scrolled) {
			part.scrollTop = top;
		}
		const going = sheet.animate(
			{ transform: [from, "translateY(100%)"] },
			{ duration, easing: curveOf(transitionTimingFunction), fill: "forwards" },
		);
		const gone = () => rest.remove();
		going.finished.then(gone, gone);
	});
}

/** Looks what is seen of `list`, whose rows are all as high, and leaves it that alone: of hundreds the rest had to be laid out again. */
function trimOf(list: HTMLElement): () => void {
	const rows = [...list.children];
	const { top = 0, height = 0 } = rows[0]?.getBoundingClientRect() ?? {};
	const from = Math.max(0, Math.floor(-top / height)) || 0;
	const to = from + Math.ceil(innerHeight / height) + 1;
	return () => {
		if (rows.length > to - from) {
			list.style.paddingBlock = `${from * height}px ${Math.max(0, rows.length - to) * height}px`;
			list.replaceChildren(...rows.slice(from, to));
		}
	};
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
