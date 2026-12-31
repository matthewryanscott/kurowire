// Who asks this person something by Pi's own way, for an answer or for a right, and still waits for it. Pi counts that to how a
// session stands only while its run goes on, and it ends as the agent has asked. The person's inbox knows it of all at once.

import { BACKGROUND_CONTEXT, RequestInbox, type RequestView, type Static } from "@earendil-works/pi-roam/v1";
import { useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect } from "react";
import type { StatusStore } from "../stores/statuses.ts";
import { plainWords } from "../words.ts";
import { QuestionsRequest } from "./kept.ts";

const NONE = {};
const READ = ["revision"] as const;
/** The most Pi gives at once. Who has more open sees it of those asked last. */
const MOST = 100;

/** What each session asks, the newest first, in a line. Ours are known already (`here.tsx`). */
function wordsOf(rows: readonly Static<typeof RequestView>[]): ReadonlyMap<string, string> {
	const asks = new Map<string, string>();
	for (const { type, conversation, description, why } of rows) {
		if (type !== QuestionsRequest.name && conversation !== undefined && !asks.has(conversation.session)) {
			asks.set(conversation.session, `Asks you: ${[description, why].map(plainWords).filter(Boolean).join(" · ")}`);
		}
	}
	return asks;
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
					statuses.asked(wordsOf(rows));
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
