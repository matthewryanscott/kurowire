// Whether anything one sees lies over something else.

import type { Hands } from "./hands.ts";

/** Which words, signs and buttons seen in `inside` lie over each other, or end outside of it. */
export const laps = (h: Hands, inside: string) =>
	h.js<string[]>(`(() => {
		const root = document.querySelector(${JSON.stringify(inside)});
		const says = (one) => [...one.childNodes].some((node) => node.nodeType === 3 && node.textContent.trim() !== "");
		// A face is two drawings, one over the other.
		const seen = [...root.querySelectorAll("*")].filter((one) =>
			(says(one) || one.matches("svg, [data-kurowire-pill]")) && one.closest("svg *, [data-kurowire-mood], [data-kurowire-port]") === null &&
			one.checkVisibility({ opacityProperty: true, visibilityProperty: true }));
		const boxOf = (one) => {
			let { left, top, right, bottom } = one.getBoundingClientRect();
			for (let up = one.parentElement; up !== null && root.contains(up); up = up.parentElement) {
				if (getComputedStyle(up).overflow !== "visible") {
					const cut = up.getBoundingClientRect();
					[left, top] = [Math.max(left, cut.left), Math.max(top, cut.top)];
					[right, bottom] = [Math.min(right, cut.right), Math.min(bottom, cut.bottom)];
				}
			}
			return { left, top, right, bottom };
		};
		const nameOf = (one) => (one.textContent.trim() || one.closest("[aria-label], [title]")?.getAttribute("aria-label") || one.localName).slice(0, 40);
		const all = seen.map((one) => ({ one, box: boxOf(one) })).filter(({ box }) => box.right > box.left && box.bottom > box.top);
		if (all.length < 2) return ["nothing is seen"];
		const edge = root.getBoundingClientRect();
		return all.flatMap(({ one, box }, at) => [
			...(box.right > edge.right + 0.5 || box.left < edge.left - 0.5 ? [nameOf(one) + " ends outside"] : []),
			...all.slice(at + 1)
				.filter(({ one: other }) => !one.contains(other) && !other.contains(one))
				.filter(({ box: other }) =>
					Math.min(box.right, other.right) - Math.max(box.left, other.left) > 0.5 &&
					Math.min(box.bottom, other.bottom) - Math.max(box.top, other.top) > 0.5)
				.map(({ one: other }) => nameOf(one) + " and " + nameOf(other)),
		]);
	})()`);
