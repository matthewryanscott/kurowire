// The phone's own way back: each thing that opens over another is a step in the page's history, so a swipe from the edge
// closes the last one. Closed by a press, its step goes too.
//
// What is open is what counts, and the history follows it a moment later: a sheet that closes as a card opens leaves its step
// to that. To go back and to add a step in one breath ends in either order, depending on the browser.

import { noteBack } from "./measure.ts";

interface Step {
	/** `isSeen`: the phone has shown it going away already. */
	readonly close: (isSeen: boolean) => void;
}
const steps: Step[] = [];
let isGoing = false;
let timer: ReturnType<typeof setTimeout> | undefined;

const depthOf = (state: unknown): number => (state as { readonly depth?: number } | null)?.depth ?? 0;

/** Has the history as many steps as there are things open. */
function follow(): void {
	timer = undefined;
	if (isGoing) {
		return;
	}
	const by = steps.length - depthOf(history.state);
	if (by < 0) {
		isGoing = true;
		history.go(by);
		return;
	}
	for (let n = 0; n < by; n++) {
		history.pushState({ depth: depthOf(history.state) + 1 }, "");
	}
}
const soon = (): void => {
	timer ??= setTimeout(follow);
};

addEventListener("popstate", (event) => {
	if (isGoing) {
		isGoing = false;
		soon();
		return;
	}
	const depth = depthOf(event.state);
	const isSeen =
		(event as PopStateEvent & { readonly hasUAVisualTransition?: boolean }).hasUAVisualTransition === true;
	noteBack(isSeen);
	while (steps.length > depth) {
		steps.pop()?.close(isSeen);
	}
	// Forward leads to what isn't open any more.
	soon();
});

/** Something opened; answers what to call once it is closed by a press: what opened over it is closed with it. */
export function enter(close: Step["close"]): () => void {
	const step = { close };
	steps.push(step);
	soon();
	return () => {
		const at = steps.indexOf(step);
		if (at !== -1) {
			steps.length = at;
			soon();
		}
	};
}
// Loaded again, nothing is open: the steps of before mean nothing any more.
history.replaceState({ depth: 0 }, "");
