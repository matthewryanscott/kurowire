// Tells the grid that who reported on its sector goes on: at the first step of a run that began after that, so what it
// said is over. On its worker, which is awake then anyway; nothing else knows for sure when a run began.

import { contribute, reportError } from "@earendil-works/pi-roam/v1";
import { chord, GenerationTask, hook, LiveDoc } from "@earendil-works/pi-roam/v1/worker";
import { SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { asksIn } from "./glimpses.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { deskAt, gridAt, type Held } from "./tools/on-grid.ts";

/** How much of a run is read for what began it. */
const PAGE = 50;

/** `held`: the grid this session is on. */
export function goingOn(host: PluginHost, held: () => Held | undefined) {
	let settings: { readonly value: SessionSettings | null | undefined } | undefined;
	contribute(host, kurowirePlugin.id("going-on"), (self) => {
		settings = self.registry(SessionSettings);
	});
	/** Whether conversation `id` is the agent's own: a subagent of its goes on with nothing. */
	const isMain = (id: unknown) => settings?.value?.known === true && settings.value.main === String(id);
	return hook(GenerationTask, {
		beforeRequest: async (_request, api, context) => {
			const on = held();
			const at = on === undefined ? null : (deskAt(on)?.me.reported ?? null);
			if (on === undefined || at === null || !isMain(api.conversationId)) {
				return;
			}
			const first = (await api.snapshot(LiveDoc, api.conversationId, context))?.run?.first;
			if (first === undefined) {
				return;
			}
			const { items } = await api.entries({ minEntryId: first, order: "ascending" }, PAGE, undefined, context);
			const begun = items[0]?.model?.[0]?.timestamp ?? 0;
			// With a helper's answer it is at the same work still.
			if (begun <= at || !items.some(asksIn)) {
				return;
			}
			try {
				await chord(async (ctx) => gridAt(on)?.goOn({ at }, ctx), context);
			} catch (error) {
				// Its work doesn't wait for that. It is told again at the next step.
				reportError("kurowire: telling that an agent goes on", error, context);
			}
		},
	});
}
