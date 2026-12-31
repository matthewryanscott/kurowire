// Who asks this person something by Pi's own way, for an answer or for a right, and still waits for it. Pi counts that to how a
// session stands only while its run goes on, and it ends as the agent has asked. The person's inbox knows it of all at once.

import { BACKGROUND_CONTEXT, RequestInbox, type RequestView, type Static } from "@earendil-works/pi-roam/v1";
import { useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import type { Row } from "../ends/shape.ts";
import type { StatusStore } from "../stores/statuses.ts";
import { plainWords } from "../words.ts";
import { QuestionsRequest } from "./kept.ts";

const NONE = {};
const READ = ["revision"] as const;
/** The most Pi gives at once. Who has more open sees it of those asked last. */
const MOST = 100;

type Asked = Extract<Row, { kind: "request" }>;
/** What a session asks by Pi's own way. */
export interface ByPi {
	/** The newest of it, in a line. */
	readonly words: string;
	/** All of it that Pi has written into the conversation, the oldest first. */
	readonly rows: readonly Asked[];
}

/** What each session asks, out of the inbox's `rows`. Ours are known already (`here.tsx`). Pure. */
export function askedIn(rows: readonly Static<typeof RequestView>[]): ReadonlyMap<string, ByPi> {
	const asks = new Map<string, ByPi>();
	for (const { type, conversation, description, request, why } of rows) {
		if (type === QuestionsRequest.name || conversation === undefined) {
			continue;
		}
		const { session, entry } = conversation;
		const { words, rows: later } = asks.get(session) ?? {
			words: `Asks you: ${[description, why].map(plainWords).filter(Boolean).join(" · ")}`,
			rows: [],
		};
		const row: readonly Asked[] = entry === undefined ? [] : [{ kind: "request", request, entry }];
		asks.set(session, { words, rows: [...row, ...later] });
	}
	return asks;
}

/**
 * `kept`, and after it what is asked and isn't in it. Pi writes a question into the conversation in its own time: where the agent was
 * done by then, its end was said without it. And who worked on for long asked further up than is kept.
 */
export function withAsked<T extends { readonly rows: readonly Row[] }>(kept: T, asks: ByPi | undefined): T {
	const has = new Set(kept.rows.map((row) => (row.kind === "request" ? row.request : undefined)));
	const late = asks?.rows.filter(({ request }) => !has.has(request)) ?? [];
	return late.length === 0 ? kept : { ...kept, rows: [...kept.rows, ...late] };
}

/** Has `statuses` know who asks by Pi's own way. */
export function useAskedByPi(statuses: StatusStore): void {
	const host = useHost();
	const hold = useHeld(RequestInbox, NONE, READ);
	const revision = hold.kind === "ready" ? hold.held.data.revision : undefined;
	useEffect(() => {
		if (revision === undefined) {
			return;
		}
		let isOver = false;
		const read = host.root(
			async (ctx) => (await ctx.get(RequestInbox, NONE)).actionablePage({ limit: MOST }, ctx),
			BACKGROUND_CONTEXT,
		);
		read.then(
			({ rows }) => {
				if (!isOver) {
					statuses.asked(askedIn(rows));
				}
			},
			// Out of reach just now: what is known stays, and the next change reads it anew.
			() => undefined,
		);
		return () => {
			isOver = true;
		};
	}, [revision, host, statuses]);
}
