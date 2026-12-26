// What waits to be read by an agent, on its session's worker. A task given to an agent at work is read once that work is
// done, and until then it can be taken out again. Pi lets only a person do that, with their own words.

import { allow, constant, deny, until } from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { InboxDoc } from "@earendil-works/pi-roam/v1/worker";
import { SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { Queue } from "./contract.ts";
import type { PluginHost } from "./root.ts";
import { sure } from "./sure.ts";

type Waiting = NonNullable<ReturnType<typeof InboxDoc.definition.initial>>["items"][number];

export function serveQueue(host: PluginHost): void {
	host.serve(
		Queue,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			return {
				withdraw: async ({ mark }, ctx) => {
					const { durable } = sure(await until(harness, (open) => open !== undefined, ctx));
					const now = await until(settings, (known) => known !== undefined, ctx);
					if (!now?.known) {
						return false;
					}
					const id = conversationId(now.main);
					const items = (await durable.snapshot(InboxDoc, id, ctx))?.items ?? [];
					const task = items.find((item) => isTask(item, mark));
					// It may be read in this very moment: then it isn't withdrawn.
					return task !== undefined && (await durable.abortSubmission(task.id, ctx, id)) === "aborted";
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("kurowire: for the server only")),
		},
	);
}

/** Whether `item` is the task marked `mark`, and not words that only name it. */
function isTask(item: Waiting, mark: string): boolean {
	if (item.mode === "write" || inputAuthor(item.entry)?.kind !== "agent" || typeof item.content === "string") {
		return false;
	}
	const [said] = saidParts(item.content, item.entry);
	return said?.type === "text" && said.text.startsWith(mark);
}
