// What feeds a card shown in a glance: what its agent does while it works, told by its own process, and what the server keeps
// of it once it ended. A look from afar starts nobody.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { usePageSlot } from "@earendil-works/pi-roam/v1/web";
import { memo, useEffect } from "react";
import { useAtWork, useEnd } from "../ends/held.ts";
import { useStill } from "../kurowire.ts";
import { useStatus } from "../stores/statuses.ts";
import { Ended, nameOf, useTakenOver } from "./ended.ts";

/** Reads what a card shown in a glance says, while it is in view; draws nothing. */
export const GlanceFeed = memo(function GlanceFeedView({ id }: { readonly id: SessionId }) {
	const { statuses } = useStill();
	const status = useStatus(statuses, id);
	const [ended] = usePageSlot(Ended, id);
	const end = nameOf(status);
	if (status.runs) {
		return <Follow id={id} />;
	}
	return status.main === undefined || end === "" || ended?.of === end ? null : <Kept id={id} />;
});

/** Takes over how it ended, once that was told. Until then what is known from before stays. */
const Kept = memo(function KeptView({ id }: { readonly id: SessionId }) {
	const { statuses } = useStill();
	const status = useStatus(statuses, id);
	useTakenOver(id, useEnd(id, status, false).end, status);
	return null;
});

const Follow = memo(function FollowView({ id }: { readonly id: SessionId }) {
	const { glimpses, statuses } = useStill();
	const now = useAtWork(id, useStatus(statuses, id));
	useEffect(() => {
		if (now !== undefined) {
			glimpses.set(id, now);
		}
	}, [glimpses, id, now]);
	useEffect(() => () => glimpses.settle(id), [glimpses, id]);
	return null;
});
