// What is said for a moment, a message or a hint, stands right over what is at the foot of what one looks at, however high that
// is just then: a box grows with what one writes and with large letters, and buttons to answer stand in its place.

import { type RefObject, useLayoutEffect } from "react";

/** One on its way back into its card isn't looked at any more. */
const HERE = "[data-kurowire-page]:not([inert], [inert] *)";
/** What stands at the foot: lines and buttons of ours, Pi's box, and what one presses in a note. */
const FEET = "[data-kurowire-foot], [data-main-foot], [data-markdown-documents-view] > :first-child";

/** How high what stands at the foot of `holds` reaches. A keyboard that comes moves both, and nothing between them. */
function reachOf(holds: Element, feet: readonly Element[]): number {
	const { bottom } = holds.getBoundingClientRect();
	const tops = feet.map((foot) => foot.getBoundingClientRect()).filter(({ height }) => height > 0);
	return bottom - Math.min(bottom, ...tops.map(({ top }) => top));
}

/** Keeps `--foot` of `element` as high as what is at the foot, while `isOn`. `at`: what one looks at; it is looked for anew. */
export function useOverFoot(element: RefObject<HTMLElement | null>, isOn: boolean, at: string): void {
	// biome-ignore lint/correctness/useExhaustiveDependencies: another card, or another line at its foot, is another foot.
	useLayoutEffect(() => {
		const { current } = element;
		if (current === null || !isOn) {
			return;
		}
		const seen = new Set<Element>();
		const place = () => {
			const page = document.querySelector(HERE);
			const holds = page === null ? current.parentElement : (page.querySelector("[data-kurowire-rides]") ?? page);
			const feet = [...(holds?.querySelectorAll(FEET) ?? [])];
			for (const foot of feet) {
				if (!seen.has(foot)) {
					seen.add(foot);
					sized.observe(foot);
				}
			}
			current.style.setProperty("--foot", `${holds ? reachOf(holds, feet) : 0}px`);
		};
		const sized = new ResizeObserver(place);
		place();
		return () => sized.disconnect();
	}, [element, isOn, at]);
}
