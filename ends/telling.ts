// Says what an agent on a grid came to, at the end of each of its runs and from its own process, which is awake then anyway.
// So nobody has to start it later to know.

import { contribute, reportError } from "@earendil-works/pi-roam/v1";
import { chord, GenerationTask, hook, UsageDoc } from "@earendil-works/pi-roam/v1/worker";
import { SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { kurowirePlugin } from "../plugin.ts";
import type { PluginHost } from "../root.ts";
import { deskAt, type Held } from "../tools/on-grid.ts";
import { Ends } from "./contract.ts";
import { endOf } from "./shape.ts";

/** How much of a conversation is read for it, from its end. */
const PAGE = 100;

/** `held`: the grid this session is on. */
export function telling(host: PluginHost, held: () => Held | undefined) {
	let settings: { readonly value: SessionSettings | null | undefined } | undefined;
	contribute(host, kurowirePlugin.id("ends"), (self) => {
		settings = self.registry(SessionSettings);
	});
	return hook(GenerationTask, {
		onRunEnd: async (run, api, context) => {
			const on = held();
			const session = on === undefined ? undefined : deskAt(on)?.me.id;
			const main = settings?.value;
			// What a subagent of its came to is in its own answer.
			if (session === undefined || main?.known !== true || main.main !== String(api.conversationId)) {
				return;
			}
			const conversation = main.main;
			try {
				const [{ items, next }, usage] = await Promise.all([
					api.entries({ order: "descending" }, PAGE, undefined, context),
					api.snapshot(UsageDoc, api.conversationId, context),
				]);
				const isFailed = run.kind === "unanswered" && run.reason !== "aborted";
				const end = endOf({ docs: { "pi.usage": usage ?? null }, entries: items.toReversed() } as never, {
					conversation,
					failed: isFailed ? (run.detail ?? run.reason) : undefined,
					at: api.now(),
					isWhole: next === undefined,
				});
				await chord(async (ctx) => (await ctx.get(Ends, { session })).tell(end, ctx), context);
			} catch (error) {
				// A card that finds nothing newer has it read (`serve.ts`).
				reportError("kurowire: saying what an agent came to", error, context);
			}
		},
	});
}
