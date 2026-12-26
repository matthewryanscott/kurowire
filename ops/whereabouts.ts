// Which grid a session is on. It is on one at most: it works in one folder, reaches whom one grid says, and leaves with one.
// Every grid of this Pi counts, wherever it is; that nobody comes to two at once, the store sees to as it writes.

import { type Caller, callerKeyOf, invalid, type SessionId, type ThingId, Workspace } from "@earendil-works/pi-roam/v1";
import { Things } from "@earendil-works/pi-roam/v1/server";
import type { Root } from "../root.ts";
import type { Sponsor } from "../shapes.ts";
import { boardOf, KurowireStore } from "../store.ts";
import { onGridWords } from "../words.ts";

/** A session on a grid: what that is called and where it is, `""` where whoever asks may not see it. */
export interface Whereabouts {
	readonly session: SessionId;
	readonly grid: string;
	readonly place: string;
}

/** Which of `sessions` are on a grid but `but`, as `caller` may know it. */
export async function whereAre(
	sessions: readonly SessionId[],
	but: ThingId | undefined,
	caller: Caller | Sponsor,
	root: Root,
): Promise<Whereabouts[]> {
	const store = await root.get(KurowireStore, {});
	const found = await store.whereAre({ sessions: [...sessions], ...(but === undefined ? {} : { but }) }, root);
	return Promise.all(
		found.map(async ({ session, grid }) => ({ session, ...((await seen(grid, caller, root)) ?? UNSEEN) })),
	);
}
const UNSEEN = { grid: "", place: "" };

/** What grid `grid` is called and where it is; `undefined`: `caller` may not open it, or its project is archived. */
async function seen(grid: ThingId, caller: Caller | Sponsor, root: Root) {
	const things = await root.get(Things, {});
	const { place } = await boardOf(grid, root);
	if ((await things.answerOf({ workspace: place, thing: grid, callerKey: callerKeyOf(caller) }, root)) === null) {
		return;
	}
	const { info } = await root.get(Workspace, { workspace: place });
	return { grid: (await things.nameOf({ thing: grid }, root)) ?? "", place: info.value.name };
}

/** Refuses sessions that are on another grid than `grid`, and says which. */
export async function checkOnNoOther(
	sessions: readonly SessionId[],
	grid: ThingId,
	caller: Caller | Sponsor,
	root: Root,
): Promise<void> {
	const [first] = await whereAre(sessions, grid, caller, root);
	if (first !== undefined) {
		// An archived one can't be asked its name.
		const name = await root.get(Workspace, { workspace: first.session }).then(
			({ info }) => info.value.name,
			() => "",
		);
		throw invalid("args", `kurowire: ${name || "that session"} is ${onGridWords(first)}`);
	}
}
