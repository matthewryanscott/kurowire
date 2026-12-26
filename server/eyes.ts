// The way from an operator to the pages that have its grid open: what each shows, and that it show something else. Nothing
// of it is kept: whoever has the grid in front of them answers at once, and a view is told only when it is asked for.

import { arr, event, method, obj, sleep, ThingId } from "@earendil-works/pi-roam/v1";
import { newId } from "../deliver.ts";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost } from "../root.ts";
import { Asked, Asking, Id, Look } from "../shapes.ts";

/** How long answers are waited for: a page moves its view first, and may be far away. */
const WAIT_MS = 900;
/** The most pages that are heard. */
const PAGES = 50;

const Answer = obj({ asked: Id, look: Look });

export const Eyes = kurowirePlugin.local("eyes", {
	version: 1,
	params: { grid: ThingId },
	members: {
		asked: event(Asked),
		/** Asks every page; what those answer that show the grid. */
		ask: method(Asking, arr(Look)),
		answer: method(Answer),
	},
});

export function serveEyes(host: PluginHost): void {
	host.serve(Eyes, (_params, self) => {
		const asked = self.events<Asked>();
		const heard = new Map<string, Look[]>();
		return {
			asked,
			ask: async (what, ctx) => {
				const id = newId();
				const looks: Look[] = [];
				heard.set(id, looks);
				try {
					asked.emit({ ...what, id });
					await sleep(WAIT_MS, ctx);
				} finally {
					heard.delete(id);
				}
				return looks;
			},
			answer: async ({ asked: id, look }) => {
				const looks = heard.get(id);
				if (looks !== undefined && looks.length < PAGES) {
					looks.push(look);
				}
				return null;
			},
		};
	});
}
