// What feeds a card shown in a glance: its agent's conversation, followed while it works, and what the server keeps of it once
// it ended. A look from afar starts nobody.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { type ConversationView, slotOf, useHeld, useHost, usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect, useEffectEvent, useMemo, useRef } from "react";
import { useEnd } from "../ends/held.ts";
import { glimpseOf } from "../glimpses.ts";
import { useStill } from "../kurowire.ts";
import { useStatus } from "../stores/statuses.ts";
import { useTurn } from "../stores/turns.ts";
import { Ended, nameOf, pastOf, UNREAD } from "./ended.ts";

/** Reads what a card shown in a glance says, while it is in view; draws nothing. */
export const GlanceFeed = memo(function GlanceFeedView({ id }: { readonly id: SessionId }) {
	const { statuses, turns } = useStill();
	const status = useStatus(statuses, id);
	const [ended] = usePageSlot(Ended, id);
	const working = status.activity === "working";
	const end = nameOf(status);
	const unread = end !== "" && ended?.of !== end;
	const turn = useTurn(turns, id, status.main !== undefined && unread && !working);
	if (status.main === undefined || !(working || turn)) {
		return null;
	}
	return working ? <Follow id={id} main={status.main as ConversationKey} /> : <Kept id={id} of={end} />;
});

/** Takes over how it ended, once; `of`: which end that is. */
const Kept = memo(function KeptView({ id, of }: { readonly id: SessionId; readonly of: string }) {
	const { statuses } = useStill();
	const { end, state } = useEnd(id, useStatus(statuses, id), false);
	const ended = slotOf(useHost(), Ended, id);
	useEffect(() => {
		if (end !== undefined) {
			ended.set((before) => pastOf(end, of, before));
		} else if (state !== "coming") {
			// Nobody told it: what is known from before stays, and it isn't asked again.
			ended.set((before) => ({ ...(before ?? UNREAD), of }));
		}
	}, [end, state, of, ended]);
	return null;
});

const VIEW = ["view"] as const;
/** How often a glance is worked out again while an answer streams in. */
const EVERY = 200;

const Follow = memo(function FollowView({ id, main }: { readonly id: SessionId; readonly main: ConversationKey }) {
	const { glimpses } = useStill();
	const params = useMemo(() => ({ session: id, conversation: main }), [id, main]);
	const hold = useHeld(AgentConversation, params, VIEW);
	// Durable's view, `null` until it arrived.
	const view =
		hold.kind === "ready" ? ((hold.held.data.view ?? undefined) as ConversationView | undefined) : undefined;
	const due = useRef<ReturnType<typeof setTimeout>>(undefined);
	const look = useEffectEvent(() => {
		due.current = undefined;
		if (view !== undefined) {
			glimpses.set(id, glimpseOf(view));
		}
	});
	useEffect(() => {
		if (view !== undefined) {
			due.current ??= setTimeout(look, EVERY);
		}
	}, [view]);
	useEffect(
		() => () => {
			clearTimeout(due.current);
			due.current = undefined;
			glimpses.settle(id);
		},
		[glimpses, id],
	);
	return null;
});
