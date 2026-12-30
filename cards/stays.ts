// Keeps what one reads further up in the still end of a conversation where it is, whatever comes or goes around it: a row, a
// question, the answer to one. It stands on its end (`still.module.css`), so without this all of it would move up as more is
// said. Chrome keeps a row in place by itself, but not everywhere; Safari doesn't at all before 27.

import { type RefObject, useEffect, useRef } from "react";

/** This close to the end one is at it, and stays there. */
const NEAR = 40;

/** What one reads: a row, or its questions, which stand in a part of their own after the rows (`questions/place.ts`). */
const PARTS = "[data-kurowire-rows] > *, :scope > :not(:first-child)";
/** Where that is, in pixels of the card's own: it may be zoomed. */
interface Read {
	readonly part: Element;
	/** How far under the upper edge it begins. */
	readonly under: number;
	/** How far it is scrolled. */
	readonly at: number;
}

const underIn = (scroller: HTMLElement, part: Element): number => {
	const all = scroller.getBoundingClientRect();
	return (part.getBoundingClientRect().top - all.top) / (all.width / scroller.offsetWidth || 1);
};

/** What is in the middle of `scroller`; `undefined`: one is at the end. */
function readIn(scroller: HTMLElement): Read | undefined {
	if (scroller.scrollTop > -NEAR) {
		return undefined;
	}
	const { top, height } = scroller.getBoundingClientRect();
	// One that isn't drawn is nowhere, which a browser calls the corner of the page.
	const part = [...scroller.querySelectorAll(PARTS)].findLast((each) => {
		const box = each.getBoundingClientRect();
		return box.height > 0 && box.top <= top + height / 2;
	});
	return part === undefined ? undefined : { part, under: underIn(scroller, part), at: scroller.scrollTop };
}

/** How far what one `read` was moved by something else than one's own scrolling. */
function movedIn(scroller: HTMLElement, read: Read | undefined): number {
	if (read?.part.isConnected !== true) {
		return 0;
	}
	// Where there is less than there was, the browser scrolls by itself: as far up as it goes now.
	const from = Math.max(read.at, scroller.clientHeight - scroller.scrollHeight);
	return underIn(scroller, read.part) - read.under + scroller.scrollTop - from;
}

/** For what scrolls. */
export function useStays(): RefObject<HTMLDivElement | null> {
	const scroller = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const box = scroller.current;
		if (box === null) {
			return;
		}
		let read = readIn(box);
		// By a scroll as well: something may have come right before it.
		const stay = () => {
			const moved = movedIn(box, read);
			if (Math.abs(moved) >= 1) {
				box.scrollTop += moved;
			}
			read = readIn(box);
		};
		const sized = new ResizeObserver(stay);
		const observe = () => {
			for (const part of box.children) {
				sized.observe(part);
			}
		};
		observe();
		// The part with its questions comes and goes with them.
		const parts = new MutationObserver(() => {
			observe();
			stay();
		});
		parts.observe(box, { childList: true });
		box.addEventListener("scroll", stay, { passive: true });
		return () => {
			sized.disconnect();
			parts.disconnect();
			box.removeEventListener("scroll", stay);
		};
	}, []);
	return scroller;
}
