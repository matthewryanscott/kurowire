// Which card one is inside of, on a phone. The address says it, so that the phone's own way back leads out of it again, and a
// page that is loaded once more is at the same place.

import type { RouteShape, ViewRoute } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

/** The card one is inside of; `undefined`: one looks at the map. */
export type Place = string | undefined;

export const PlaceRoute: RouteShape<Place> = {
	parse: ([card, ...rest]) => (rest.length > 0 ? undefined : { value: card, inner: [] }),
	format: (card) => (card === undefined ? [] : [card]),
};

/**
 * Which card is open, and how to open another or none. From the map a card is a step of its own in the page's history; the next
 * one takes its place, so that back leads to the map however far one swiped. A desktop takes over what a phone's address says,
 * and has none of its own.
 */
export function usePlace(route: ViewRoute<Place>, isPhone: boolean): readonly [Place, (to: Place) => void] {
	const [open, setOpen] = useState(route.value);
	/** What the address says, as far as it was written or taken over here. */
	const known = useRef(route.value);
	const latest = useRef({ route, isPhone });
	useLayoutEffect(() => {
		latest.current = { route, isPhone };
		if (route.value !== known.current) {
			known.current = route.value;
			setOpen(route.value);
		}
	}, [route, isPhone]);
	const go = useCallback((to: Place) => {
		const now = latest.current;
		if (now.isPhone && to !== undefined && known.current === undefined) {
			// Before anything of it is drawn: with a step a browser keeps how far all was scrolled, and as one comes back it
			// would put the pages back to where they were then.
			known.current = to;
			now.route.go(to);
		}
		setOpen(to);
	}, []);
	const wanted = isPhone ? open : undefined;
	useEffect(() => {
		if (wanted === known.current) {
			return;
		}
		// A sheet that the same press closes takes its own step first.
		const soon = setTimeout(() => {
			known.current = wanted;
			latest.current.route.replace(wanted);
		});
		return () => clearTimeout(soon);
	}, [wanted]);
	return [open, go];
}

/** How long after the phone moved the page back itself that is still the same step. */
const SAME_STEP = 300;
let shownAt = Number.NEGATIVE_INFINITY;
/** The phone draws the way back itself as one swipes from the edge of its screen, and says so with the step. */
const hear = (event: Event): void => {
	if ((event as PopStateEvent | NavigateEvent).hasUAVisualTransition) {
		shownAt = performance.now();
	}
};

/** Follows whether the phone has shown a step back already: it isn't shown twice. */
export function useShownBack(): void {
	useEffect(() => {
		// Of the two only one may come, and the page hears of the step before the second.
		navigation.addEventListener("navigate", hear);
		addEventListener("popstate", hear, true);
		return () => {
			navigation.removeEventListener("navigate", hear);
			removeEventListener("popstate", hear, true);
		};
	}, []);
}
export const isBackShown = (): boolean => performance.now() - shownAt < SAME_STEP;
