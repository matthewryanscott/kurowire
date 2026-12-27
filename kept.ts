// What this browser remembers of Kurowire (where the view was, what is collapsed, the theme), each under the plugin's
// name. Before 0.11 that name was `ghost.kurowire`: what was kept under it moves over the first time this is read. Where
// the view was goes with the grid it was of, which has another id now.

import { keyOf } from "./kept-key.ts";
import { sure } from "./sure.ts";

const FORMER = "ghost.kurowire.";

/** What was kept of a grid by its id. */
const OF_A_GRID = /^(?:camera|sector|folders)(?:\.|$)/u;

try {
	for (const key of Object.keys(localStorage)) {
		if (!key.startsWith(FORMER)) {
			continue;
		}
		const what = key.slice(FORMER.length);
		if (!OF_A_GRID.test(what) && localStorage.getItem(keyOf(what)) === null) {
			localStorage.setItem(keyOf(what), sure(localStorage.getItem(key)));
		}
		localStorage.removeItem(key);
	}
} catch {
	// A closed or full storage: it starts as on a new device.
}
