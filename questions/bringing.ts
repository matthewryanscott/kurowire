// Brings what a person answered to the agent that asked, in their name, and tells what that means for a task it is at: one
// it can't finish without an answer is open until it has read it (`ops/turns.ts`).

import { reportError, type SessionId } from "@earendil-works/pi-roam/v1";
import { runMark } from "../board/answers.ts";
import { kurowireAuthor, tell } from "../deliver.ts";
import { inTurn } from "../lists.ts";
import type { Root } from "../root.ts";
import type { Asked } from "./kept.ts";
import { AskedStore, askedSince } from "./store.ts";

/** What answer `sending` to matter `id` goes under with its agent. */
const requestOf = ({ id }: Pick<Asked, "id">, sending: number) => `kurowire:asked:${id}:${sending}`;

/** What tells one state of `asked` from another. */
export const askedNews = (asked: readonly Asked[]): string[] =>
	asked.map(
		({ id, left, sendings }) =>
			`${id} ${left.length} ${sendings.length} ${sendings.filter((one) => one.delivered).length}`,
	);

/**
 * Says to `session` what was answered and it doesn't have yet. `alone`: somebody waits for what it says to something
 * else, so it reads this in a run of its own, or in the one in which it asked. A stop or a frozen grid keeps back
 * nothing: a person wrote it.
 */
export async function bringAnswers(
	session: SessionId,
	asked: readonly Asked[],
	alone: boolean,
	root: Root,
): Promise<void> {
	const store = await root.get(AskedStore, {});
	await inTurn(asked, async (one) => {
		for (const [sending, { by, name, text, delivered }] of one.sendings.entries()) {
			if (delivered) {
				continue;
			}
			// biome-ignore-start lint/performance/noAwaitInLoops: it reads one after the other.
			const said = await tell(
				session,
				{
					request: requestOf(one, sending),
					author: by === null ? kurowireAuthor() : { kind: "person", person: by, name },
					text,
					alone,
					since: one.at,
					wakes: true,
				},
				root,
			);
			if (said === "busy" || said === "stopped") {
				return;
			}
			if (said === "lost") {
				reportError(
					"kurowire: bringing an answer",
					new Error(`Pi doesn't know answer ${sending} to ${one.id}`),
					root,
				);
			}
			await store.delivered({ id: one.id, sending }, root);
			// biome-ignore-end lint/performance/noAwaitInLoops: it reads one after the other.
		}
	});
}

/** A part of what a task came to: when it was given on or asked, and what its answer went under; none: it isn't there. */
export interface Part {
	readonly id: string;
	readonly at: number;
	readonly requests: readonly string[];
}

/** What `session` asked since `at` and can't go on without: each answer a part, and what is open one that isn't back. */
export async function askedParts(session: SessionId, at: Asked["at"], root: Root): Promise<readonly Part[]> {
	return (await askedSince(session, at, root))
		.filter(({ waits }) => waits)
		.flatMap((asked) => [
			...asked.sendings.map((_one, n) => ({
				id: `${asked.id} ${n}`,
				at: asked.at,
				requests: [requestOf(asked, n)],
			})),
			...(asked.left.length === 0 ? [] : [{ id: `${asked.id} open`, at: asked.at, requests: [] }]),
			// Closed by the agent: what it says in that run is its answer, unless it is told of it.
			...(asked.closed?.run === null || asked.closed === null || asked.sendings.some(({ by }) => by === null)
				? []
				: [{ id: `${asked.id} closed`, at: asked.at, requests: [runMark(asked.closed.run)] }]),
		]);
}
