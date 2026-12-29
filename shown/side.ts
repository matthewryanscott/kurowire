// What a conversation on the grid opens: a file, a folder, steps, what changed. Pi shows those in the area beside a session;
// a card has none, so they come over the grid (`window.tsx`).

import type { SessionId, ThingId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { type SidePartToken, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { SessionParts, type SessionSide, type SideOpenOptions } from "@earendil-works/pi-roam/v1/web/transcript";
import { type RefObject, useMemo } from "react";
import type { Acts, Opened } from "../kurowire.ts";

/** Finds what was pressed, also later. A path's chip is drawn anew once it is known what it names: then it is the one in its place. */
export function backTo(pressed: Element): Opened["back"] {
	const around = pressed.parentElement;
	const at = [...(around?.children ?? [])].indexOf(pressed);
	return () => {
		const now = pressed.isConnected ? pressed : around?.children[at];
		return now instanceof HTMLElement ? now : undefined;
	};
}

/** What opens the parts of Pi over the grid; `undefined` while there are none, and nothing offers to open then. */
export function useSide(
	acts: Acts,
	session: SessionId,
	conversation: ConversationKey,
	/** What the person pressed last. */
	pressed: RefObject<Opened["back"] | undefined>,
): SessionSide | undefined {
	const parts = useRegistry(SessionParts);
	return useMemo(() => {
		if (parts === undefined) {
			return;
		}
		// Only what the person opens comes over what they look at.
		const mayCome = (options: SideOpenOptions | undefined) => options?.focus !== false;
		const openThing = (thing: ThingId, options?: SideOpenOptions) => {
			if (mayCome(options)) {
				acts.open({ kind: "thing", session, conversation, thing, piece: [], back: pressed.current });
			}
		};
		const openPart = (part: string, value: unknown, options?: SideOpenOptions) => {
			const entry = parts.find((each) => each.slot === "side" && each.part === part);
			if (entry?.slot === "side" && mayCome(options)) {
				const piece = value === undefined ? [] : entry.pieceOf(value);
				acts.open({ kind: "part", session, conversation, part, piece, back: pressed.current });
			}
		};
		// Pi's two ways to call it: with a part, a value of its and options; with a thing and options.
		const open = (what: SidePartToken<unknown> | ThingId, value?: unknown, options?: SideOpenOptions) =>
			typeof what === "string"
				? openThing(what, value as SideOpenOptions | undefined)
				: openPart(what.part, value, options);
		return { area: `kurowire/${conversation}`, open };
	}, [parts, acts, session, conversation, pressed]);
}
