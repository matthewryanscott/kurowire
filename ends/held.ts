// The end of an agent's conversation, as its card has it from the server: that starts nobody. While the agent works its own
// process says what it does (`at-work.ts`): that runs then.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo, useState } from "react";
import type { Glimpse } from "../glimpses.ts";
import type { Status } from "../stores/statuses.ts";
import { AtWork, Ends } from "./contract.ts";
import type { End, SoFar } from "./shape.ts";

const READ = ["end", "may", "mayStop"] as const;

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
	/** Whether this person may write to the agent, and stop it. */
	readonly may: boolean;
	readonly mayStop: boolean;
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
	const allowed = { may: held?.data.may === true, mayStop: held?.data.mayStop === true };
	if (isKept) {
		return { end: last, last, state: "kept", ...allowed };
	}
	if (isNew) {
		return { end: undefined, last, state: "new", ...allowed };
	}
	const isRefused = hold.kind === "failed" || hold.kind === "unavailable";
	const isLost = isRefused || (isMissing && (isRead || !reads));
	return { end: undefined, last, state: isLost ? "lost" : "coming", ...allowed };
}

/** Which object says what agent `id` does; `undefined`: it doesn't work, and nobody is to be started for it. */
function useWork(id: SessionId, { runs, main }: Status) {
	return useMemo(
		() => (runs && main !== undefined ? { session: id, conversation: main as ConversationKey } : undefined),
		[id, runs, main],
	);
}

const GLIMPSE = ["glimpse"] as const;
/** What agent `id` is at while it works; `undefined`: it doesn't, or that isn't known yet. */
export function useAtWork(id: SessionId, status: Status): Glimpse | undefined {
	const hold = useHeld(AtWork, useWork(id, status), GLIMPSE);
	return hold.kind === "ready" ? (hold.held.data.glimpse ?? undefined) : undefined;
}

const SO_FAR = ["soFar"] as const;
/** What it said and did so far while it works; `null`: that can't be had. */
export function useSoFar(id: SessionId, status: Status): SoFar | null | undefined {
	const work = useWork(id, status);
	const hold = useHeld(AtWork, work, SO_FAR);
	if (work === undefined || hold.kind === "loading") {
		return undefined;
	}
	return hold.kind === "ready" ? hold.held.data.soFar : null;
}
