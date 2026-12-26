// What waits to be read by an agent, on its session's worker. A task given to an agent at work is read once that work is
// done, and until then it can be taken out again. Pi lets only a person do that, with their own words. And its run can be
// ended with all that waits left as it is: Pi's own Stop drops what other agents gave.

import { allow, type Context, constant, deny, epochNow, until } from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor, inputDraft, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { InboxDoc, LiveDoc } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import { Queue } from "./contract.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { sure } from "./sure.ts";

const AUTHOR = { kind: "plugin", plugin: kurowirePlugin.name, name: "Kurowire" } as const;

type Waiting = NonNullable<ReturnType<typeof InboxDoc.definition.initial>>["items"][number];

export function serveQueue(host: PluginHost): void {
	host.serve(
		Queue,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			/** The session's harness and its main conversation; `undefined`: its work is over. */
			const opened = async (ctx: Context) => {
				const open = sure(await until(harness, (one) => one !== undefined, ctx));
				const now = await until(settings, (known) => known !== undefined, ctx);
				return now?.known ? { open, id: conversationId(now.main) } : undefined;
			};
			return {
				withdraw: async ({ mark }, ctx) => {
					const there = await opened(ctx);
					if (there === undefined) {
						return false;
					}
					const { id } = there;
					const { durable } = there.open;
					const items = (await durable.snapshot(InboxDoc, id, ctx))?.items ?? [];
					const task = items.find((item) => isTask(item, mark));
					// It may be read in this very moment: then it isn't withdrawn.
					return task !== undefined && (await durable.abortSubmission(task.id, ctx, id)) === "aborted";
				},
				stop: async ({ first, note }, ctx) => {
					const there = await opened(ctx);
					if (there === undefined) {
						return false;
					}
					const { open, id } = there;
					// As Pi's own Stop: else what waits elsewhere in the session would start without its tools.
					await open.ready(ctx);
					if (!(await endedRun(open.durable, id, first, ctx))) {
						return false;
					}
					// A write starts no run by itself, but has what waits read right after it.
					const { content, entry } = inputDraft(AUTHOR, note, []);
					const model = [{ role: "user" as const, content, timestamp: epochNow() }];
					const conversation = sure(await open.durable.conversation(id, ctx));
					await conversation.submit({ type: "write", entry: { ...entry, model } }, ctx);
					return true;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "server" ? allow({}) : deny("kurowire: for the server only")),
		},
	);
}

/** Ends the run of conversation `id` that began with entry `first`; whether that is what ended it. */
async function endedRun(
	durable: OpenHarness["durable"],
	id: ReturnType<typeof conversationId>,
	first: number | undefined,
	ctx: Context,
): Promise<boolean> {
	while (true) {
		// biome-ignore lint/performance/noAwaitInLoops: a run goes from one task to the next, and may do so meanwhile.
		const run = (await durable.snapshot(LiveDoc, id, ctx))?.run;
		if (run === undefined || run.first !== first) {
			return false;
		}
		await durable.abortTask(run.taskId, ctx);
		const { outcome } = (await durable.waitForTask(run.taskId, ctx)).state;
		if (outcome.status === "aborted") {
			const now = await durable.snapshot(LiveDoc, id, ctx);
			// One that had answered already ends with its answer.
			return now?.run !== undefined || now?.runFailure?.taskId === run.taskId;
		}
	}
}

/** Whether `item` is the task marked `mark`, and not words that only name it. */
function isTask(item: Waiting, mark: string): boolean {
	if (item.mode === "write" || inputAuthor(item.entry)?.kind !== "agent" || typeof item.content === "string") {
		return false;
	}
	const [said] = saidParts(item.content, item.entry);
	return said?.type === "text" && said.text.startsWith(mark);
}
