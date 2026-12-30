// What is said for a moment, a message or a hint, stands right over what is at the foot of what one looks at, however high that
// is just then: a box grows with what one writes and with large letters, and buttons to answer stand in its place.

import { type RefObject, useLayoutEffect } from "react";

/** One on its way back into its card isn't looked at any more. */
const HERE = "[data-kurowire-page]:not([inert], [data-leaves] *)";
/** What stands at the foot: lines and buttons of ours, Pi's box, and what one presses in a note. */
const FEET = "[data-kurowire-foot], [data-main-foot], [data-markdown-documents-view] > :first-child";

/** What has that foot: all that rides on a keyboard in the page one is on, or the map. */
function holderOf(said: Element): HTMLElement | null {
	const page = document.querySelector<HTMLElement>(HERE);
	return page === null ? said.parentElement : (page.querySelector<HTMLElement>("[data-kurowire-rides]") ?? page);
}
/** How high what stands at the foot of `holds` reaches. A keyboard that comes moves both, and nothing between them. */
function reachOf(holds: HTMLElement, feet: readonly Element[]): number {
	const { bottom, height: seen } = holds.getBoundingClientRect();
	const tops = feet.map((foot) => foot.getBoundingClientRect()).filter(({ height }) => height > 0);
	const reach = bottom - Math.min(bottom, ...tops.map(({ top }) => top));
	// While it still grows out of its card all of it is seen smaller than it is.
	return seen > 0 ? (reach * holds.offsetHeight) / seen : 0;
}

/** Keeps `--foot` of `element` as high as what is at the foot, while `isOn`. `at`: what one looks at; it is looked for anew. */
export function useOverFoot(element: RefObject<HTMLElement | null>, isOn: boolean, at: string): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: another card, or another line at its foot, is another foot.
	useLayoutEffect(() => {
		const { current } = element;
		const holds = current && holderOf(current);
		if (!(isOn && holds)) {
			return;
		}
		const seen = new Set<Element>();
		const place = () => {
			const feet = [...holds.querySelectorAll(FEET)];
			for (const foot of feet.filter((each) => !seen.has(each))) {
				seen.add(foot);
				sized.observe(foot);
			}
			const reach = reachOf(holds, feet);
			current.style.setProperty("--foot", `${reach}px`);
			came.disconnect();
			if (reach === 0) {
				came.observe(holds, { childList: true, subtree: true });
			}
		};
		const sized = new ResizeObserver(place);
		// The box of a conversation comes a moment after the page it is on.
		const came = new MutationObserver(place);
		place();
		return () => {
			sized.disconnect();
			came.disconnect();
		};
	}, [element, isOn, at]);
}
