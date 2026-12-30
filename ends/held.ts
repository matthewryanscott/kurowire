// The end of an agent's conversation, as its card has it from the server: that starts nobody.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import type { Status } from "../stores/statuses.ts";
import { Ends } from "./contract.ts";
import type { End } from "./shape.ts";

const READ = ["end", "may"] as const;

export interface HeldEnd {
	/** `undefined`: it isn't there, or older than what Pi says of the session. */
	readonly end: End | undefined;
	/** What it said last, though it was told something since: that stands there until more is known. */
	readonly last: End | undefined;
	/**
	 * `new`: the agent said nothing yet; `coming`: it isn't known yet whether there is one, or it is being read; `lost`:
	 * there is none to be had this way.
	 */
	readonly state: "new" | "coming" | "kept" | "lost";
	/** Whether this person may write to the agent. */
	readonly may: boolean;
}

/** How long one is looked at before what nobody kept is read from its session: that starts it, once. */
const LOOKED_AT = 1000;

/**
 * The end of agent `id`'s conversation, which stands as `status` says. `reads`: where nobody told it, it is read from the
 * session, which starts its process this once.
 */
export function useEnd(id: SessionId, { answeredAt, touchedAt, activity, main }: Status, reads: boolean): HeldEnd {
	const host = useHost();
	const params = useMemo(() => ({ session: id }), [id]);
	const hold = useHeld(Ends, params, READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const kept = held?.data.end ?? undefined;
	const since = Math.max(answeredAt, touchedAt);
	/** Up to when it was read to no avail. */
	const [read, setRead] = useState(-1);
	const isNew = activity === "new" || main === undefined;
	const last = kept !== undefined && kept.conversation === main && kept.at >= answeredAt ? kept : undefined;
	const isKept = last !== undefined && last.at >= since;
	const isMissing = held !== undefined && !isKept && !isNew && activity !== "working";
	const isRead = read >= since;
	const mayRead = reads && isMissing && !isRead;
	useEffect(() => {
		if (!mayRead) {
			return;
		}
		const timer = setTimeout(async () => {
			await host
				.root(async (ctx) => (await ctx.get(Ends, { session: id })).read({}, ctx), BACKGROUND_CONTEXT)
				.catch(() => undefined);
			// What was read is told apart from the answer, and may be on its way.
			setTimeout(setRead, LOOKED_AT, since);
		}, LOOKED_AT);
		return () => clearTimeout(timer);
	}, [mayRead, host, id, since]);
	const may = held?.data.may === true;
	if (isKept) {
		return { end: last, last, state: "kept", may };
	}
	if (isNew) {
		return { end: undefined, last, state: "new", may };
	}
	const isRefused = hold.kind === "failed" || hold.kind === "unavailable";
	const isLost = isRefused || (isMissing && (isRead || !reads));
	return { end: undefined, last, state: isLost ? "lost" : "coming", may };
}
