// How a question ends without an answer: its agent takes it back, the task it was for is over, or Pi asks it no longer. It is
// closed here and in Pi, never in one alone, and the person sees why.

import { ChordError, epochNow, invalid, type SessionId } from "@earendil-works/pi-roam/v1";
import { RequestOutcomeOf } from "@earendil-works/pi-roam/v1/server";
import { folded } from "../board/names.ts";
import { inTurn } from "../lists.ts";
import { taskAtHand } from "../ops/turns.ts";
import { Queue } from "../queue-contract.ts";
import type { Root } from "../root.ts";
import { KurowireStore } from "../store.ts";
import type { Asked } from "./kept.ts";
import { ASKED_MAX, AskedStore } from "./store.ts";

/** Has Pi take request `id` out of the Inbox. It may be closed there already. */
async function unask({ id, session }: Pick<Asked, "id" | "session">, root: Root): Promise<void> {
	try {
		await (await root.get(Queue, { session })).unask({ request: id }, root);
	} catch (error) {
		if (!(error instanceof ChordError)) {
			throw error;
		}
	}
}

/** Closes what `session` asks about `about`, as its agent says. */
export async function takeBack(
	session: SessionId,
	{ about, because }: { readonly about: string; readonly because: string },
	root: Root,
): Promise<void> {
	const store = await root.get(AskedStore, {});
	const { items } = await store.asked.of.page({ session, live: true }, ASKED_MAX, root);
	const open = items.filter(({ left }) => left.length > 0);
	const one = open.find((each) => folded(each.about) === folded(about));
	if (one === undefined) {
		const names = open.map((each) => each.about).join(", ") || "none";
		throw invalid("args", `kurowire: you ask nothing about ${about} that is open. Open are: ${names}`);
	}
	const [run, now] = [await (await root.get(Queue, { session })).run({}, root), await taskAtHand(session, root)];
	const { tasks } = await root.get(KurowireStore, {});
	const held = (await tasks.live.page({}, ASKED_MAX, root)).items.find(({ task }) => task.id === one.task)?.task;
	// What it says in this run answers another task: the one that waited for the question gets words of its own.
	const note =
		now !== null && held?.state === "open" && now !== held.id && one.waits
			? `[You took back what you asked: ${one.about}]\nThe task you asked it for still waits for your answer: [Task ${held.id}] ${held.title}`
			: null;
	if (await store.close({ id: one.id, at: epochNow(), because, run, note }, root)) {
		await unask(one, root);
	}
}

/** Why a question that is open here is over; `undefined`: it isn't. */
async function overBy({ id, task }: Asked, root: Root): Promise<string | undefined> {
	const outcome = (await root.get(RequestOutcomeOf, { request: id })).outcome.value;
	if (outcome?.kind === "expired") {
		return "Nobody answered it for as long as Pi asks.";
	}
	if (outcome?.kind === "gone" || outcome?.kind === "closed") {
		return outcome.kind === "closed" && outcome.why === "withdrawn"
			? "Its agent took it back in Pi."
			: "Its agent was away meanwhile, and Pi asks no longer. If it still matters, have it ask again.";
	}
	const row = task === null ? null : await (await root.get(KurowireStore, {})).task({ id: task }, root);
	return row === null || row.task.state === "open" || row.task.state === "done"
		? undefined
		: `The task it was for is over, “${row.task.title}”. ${row.task.result}`;
}

/** Closes those of `asked` that are over, and takes for skipped what a person declined in Pi's Inbox, by Pi's own way. */
export async function closeOver(asked: readonly Asked[], root: Root): Promise<void> {
	const store = await root.get(AskedStore, {});
	const at = epochNow();
	await inTurn(
		asked.filter(({ left }) => left.length > 0),
		async (one) => {
			const { id } = one;
			const outcome = (await root.get(RequestOutcomeOf, { request: id })).outcome.value;
			if (outcome?.kind === "declined") {
				const { by, name = "" } = outcome;
				await store.answer({ id, person: by, name, at, reply: null, matter: null }, root);
				return;
			}
			const because = await overBy(one, root);
			if (because !== undefined && (await store.close({ id, at, because, run: null, note: null }, root))) {
				await unask(one, root);
			}
		},
	);
}
