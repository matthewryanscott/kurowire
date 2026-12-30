// Whether a card can be seen: what can't isn't loaded.

import { type RefObject, useEffect, useState } from "react";

/** How far from the view's edge a card counts as seen already. */
const SOON = "240px";

/** Whether `element` is in the grid's view, or nearly; `there`: whether it is drawn at all. */
export function useInView(element: RefObject<HTMLElement | null>, there = true): boolean {
	const [inView, setInView] = useState(false);
	useEffect(() => {
		const { current } = element;
		if (current === null || !there) {
			return;
		}
		// A page that is busy hears of several changes at once, the oldest first: how it is now is the last.
		const seen = new IntersectionObserver((all) => setInView(all.at(-1)?.isIntersecting === true), {
			root: current.closest("[data-kurowire-stage]"),
			rootMargin: SOON,
		});
		seen.observe(current);
		return () => seen.disconnect();
	}, [element, there]);
	return inView;
}
