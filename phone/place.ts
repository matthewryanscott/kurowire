// Which card one is inside of, on a phone. The address says it, so that the phone's own way back leads out of it again, and a
// page that is loaded once more is at the same place. What is open is what counts: the address follows it a moment later, as a
// sheet that the same press closes takes its own step first.

import type { RouteShape, ViewRoute } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useLayoutEffect, useRef } from "react";

/** The card one is inside of; `undefined`: one looks at the map. */
export type Place = string | undefined;

export const PlaceRoute: RouteShape<Place> = {
	parse: ([card, ...rest]) => (rest.length > 0 ? undefined : { value: card, inner: [] }),
	format: (card) => (card === undefined ? [] : [card]),
};

/**
 * Keeps the address and what is open together. From the map a card is a step of its own; the next one takes its place, so that
 * back leads to the map however far one swiped. A desktop takes over what a phone's address says, and has none of its own.
 */
export function usePlace(
	route: ViewRoute<Place>,
	{
		isPhone,
		open,
		onPlace,
	}: { readonly isPhone: boolean; readonly open: Place; readonly onPlace: (to: Place) => void },
): void {
	/** What the address says, as far as it was written or taken over here. */
	const known = useRef(route.value);
	const latest = useRef(route);
	useLayoutEffect(() => {
		latest.current = route;
		if (route.value !== known.current) {
			known.current = route.value;
			onPlace(route.value);
		}
	}, [route, onPlace]);
	const wanted = isPhone ? open : undefined;
	useEffect(() => {
		if (wanted === known.current) {
			return;
		}
		const soon = setTimeout(() => {
			known.current = wanted;
			const { value, go, replace } = latest.current;
			if (value === undefined) {
				go(wanted);
			} else {
				replace(wanted);
			}
		});
		return () => clearTimeout(soon);
	}, [wanted]);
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
