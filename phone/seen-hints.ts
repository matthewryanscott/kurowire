// Which hints for the first time somebody has had. Pi keeps it for each person, as it keeps their theme: what a page that stands in
// another one keeps on a phone goes as soon as the browser is quit. The server reads this file, too: nothing in it needs a page.

import { arr, str } from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";

/** One finger moves the map and two zoom it; a swipe goes to the next one; a card that is held comes off the ground. */
export type Hint = "move" | "swipe" | "hold";

/** By their names, whatever these are: one that only a newer Kurowire knows is kept, too. */
export const SeenHints = kurowirePlugin.preference<string[]>("hints", {
	version: 1,
	schema: arr(str()),
	default: [],
});
