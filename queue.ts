// What waits to be read by an agent, and what came of what it read, on its session's worker. A task given to an agent at
// work is read once that work is done, and until then it can be taken out again. Pi lets only a person do that, with their
// own words. And Pi alone knows for sure which of an agent's words answer what: it keeps that with each input.
//
// A run can be ended here with all that waits left as it is: Pi's own Stop drops what other agents gave.

import { AssistantEntry, allow, type Context, constant, deny, epochNow, until } from "@earendil-works/pi-roam/v1";
import { conversationId, inputAuthor, inputDraft, saidParts } from "@earendil-works/pi-roam/v1/harness";
import { type ConversationId, InboxDoc, LiveDoc, type Tx } from "@earendil-works/pi-roam/v1/worker";
import { type OpenHarness, SessionHarness, SessionSettings } from "@earendil-works/pi-roam/v1/worker/harness";
import type { Stand } from "./board/answers.ts";
import { Queue } from "./contract.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";
import { sure } from "./sure.ts";

const AUTHOR = { kind: "plugin", plugin: kurowirePlugin.name, name: "Kurowire" } as const;

type Waiting = NonNullable<ReturnType<typeof InboxDoc.definition.initial>>["items"][number];

export function serveQueue(host: PluginHost): void {
	/** The stop that is under way, or the last one. */
	let stopping: Promise<boolean> = Promise.resolve(false);
	host.serve(
		Queue,
		(_params, _principal, _admitted, self) => {
			const harness = self.registry(SessionHarness);
			const settings = self.registry(SessionSettings);
			/** Where it is read: the session's main conversation; `undefined`: it has none any more. */
			const main = async (ctx: Context) => {
				const open = sure(await until(harness, (one) => one !== undefined, ctx));
				const now = await until(settings, (known) => known !== undefined, ctx);
				return now?.known ? { open, durable: open.durable, id: conversationId(now.main) } : undefined;
			};
			return {
				withdraw: async ({ mark }, ctx) => {
					const at = await main(ctx);
					if (at === undefined) {
						return false;
					}
					const { durable, id } = at;
					const items = (await durable.snapshot(InboxDoc, id, ctx))?.items ?? [];
					const task = items.find((item) => isTask(item, mark));
					// It may be read in this very moment: then it isn't withdrawn.
					return task !== undefined && (await durable.abortSubmission(task.id, ctx, id)) === "aborted";
				},
				stop: ({ first, note }, ctx) => {
					stopping = (async () => {
						const at = await main(ctx);
						if (at === undefined) {
							return false;
						}
						const { open, durable, id } = at;
						// As Pi's own Stop: else what waits elsewhere in the session would start without its tools.
						await open.ready(ctx);
						if (!(await endedRun(durable, id, first, ctx))) {
							return false;
						}
						// A write starts no run by itself, but has what waits read right after it.
						const { content, entry } = inputDraft(AUTHOR, note, []);
						const model = [{ role: "user" as const, content, timestamp: epochNow() }];
						const conversation = sure(await durable.conversation(id, ctx));
						await conversation.submit({ type: "write", entry: { ...entry, model } }, ctx);
						return true;
					})();
					return stopping;
				},
				read: async ({ requests }, ctx) => {
					const at = await main(ctx);
					return at === undefined
						? []
						: at.durable.commit(async (tx) => {
								const all: { request: string; entry: number }[] = [];
								for (const request of requests) {
									// biome-ignore lint/performance/noAwaitInLoops: a commit reads one thing at a time.
									const input = await tx.submissionByRequest(at.id, request);
									if (input !== undefined && "entry" in input && input.entry !== undefined) {
										all.push({ request, entry: input.entry });
									}
								}
								return all;
							}, ctx);
				},
				stands: async ({ requests }, ctx) => {
					// Between the end of a run and the next what waits looks as if nobody would have it read.
					await stopping.catch(() => false);
					const at = await main(ctx);
					if (at === undefined) {
						return [];
					}
					const { durable, id } = at;
					// In one commit: what is told of them was so at one moment.
					return durable.commit(async (tx) => {
						const all: { request: string; stand: Stand }[] = [];
						for (const request of requests) {
							// biome-ignore lint/performance/noAwaitInLoops: a commit reads one thing at a time.
							const stand = await standOf(tx, id, request);
							if (stand !== undefined) {
								all.push({ request, stand });
							}
						}
						return all;
					}, ctx);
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

/** How the input `request` of conversation `id` stands; `undefined`: there is none. */
async function standOf(tx: Tx, id: ConversationId, request: string): Promise<Stand | undefined> {
	const input = await tx.submissionByRequest(id, request);
	if (input?.type !== "input") {
		return undefined;
	}
	if (input.status === "unanswered") {
		return { kind: "ended", reason: input.reason, read: input.entry !== undefined };
	}
	if (input.status === "done") {
		const next = await tx.scanEntries(
			{ conversationId: id, order: "ascending", minEntryId: (input.answer + 1) as typeof input.answer },
			AFTER,
		);
		return {
			kind: "answered",
			at: timeOf(await tx.entry(input.entry)) ?? 0,
			words: wordsOf(await tx.entry(AssistantEntry, input.answer)),
			entry: input.answer,
			next: timeOf(next.items.find((entry) => inputAuthor(entry) !== undefined)) ?? null,
		};
	}
	const live = await tx.doc(LiveDoc, id);
	return input.status === "queued" && live.run === undefined
		? { kind: "left", reason: live.runFailure?.reason ?? "" }
		: { kind: "waits" };
}

/** How many entries after an answer the next input is looked for in: it comes at once, but for a note of Pi's between. */
const AFTER = 20;

type Entry = Awaited<ReturnType<Tx["scanEntries"]>>["items"][number];

const timeOf = (entry: Pick<Entry, "model"> | undefined): number | undefined => entry?.model?.[0]?.timestamp;

/** The words of an answer. */
function wordsOf(entry: Pick<Entry, "model"> | undefined): string {
	const message = entry?.model?.[0];
	return message?.role === "assistant"
		? message.content.map((part) => (part.type === "text" ? part.text : "")).join("")
		: "";
}
