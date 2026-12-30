// The end of an agent's conversation, as its card has it from the server: that starts nobody.

import { BACKGROUND_CONTEXT, type SessionId } from "@earendil-works/pi-roam/v1";
import { useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useEffect, useMemo } from "react";
import type { Status } from "../stores/statuses.ts";
import { Ends } from "./contract.ts";
import type { End } from "./shape.ts";

const READ = ["end", "may"] as const;

export interface HeldEnd {
	/** `undefined`: it isn't there, or older than what Pi says of the session: then it isn't shown. */
	readonly end: End | undefined;
	/** `new`: the agent said nothing yet; `coming`: the server hasn't said yet what it keeps; `missing`: it keeps none. */
	readonly state: "new" | "coming" | "missing" | "kept";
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
	const kept = held?.data.end;
	const isNew = activity === "new" || main === undefined;
	const isKept = kept !== undefined && kept !== null && kept.at >= Math.max(answeredAt, touchedAt);
	const isMissing = reads && kept !== undefined && !isKept && !isNew && activity !== "working";
	useEffect(() => {
		if (!isMissing) {
			return;
		}
		const read = () =>
			host.root(async (ctx) => (await ctx.get(Ends, { session: id })).read({}, ctx), BACKGROUND_CONTEXT);
		// It stays without its words then, and says so.
		const timer = setTimeout(() => void read().catch(() => undefined), LOOKED_AT);
		return () => clearTimeout(timer);
	}, [isMissing, host, id]);
	const may = held?.data.may === true;
	if (isKept) {
		return { end: kept, state: "kept", may };
	}
	if (isNew) {
		return { end: undefined, state: "new", may };
	}
	const isRefused = hold.kind === "failed" || hold.kind === "unavailable";
	return { end: undefined, state: isRefused || kept !== undefined ? "missing" : "coming", may };
}
