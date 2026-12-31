// The open questions of an agent as the page has them, what the person has filled in, and their answer on its way.

import { BACKGROUND_CONTEXT, type Reference, type SessionId } from "@earendil-works/pi-roam/v1";
import { useAction, useHeld, useHost } from "@earendil-works/pi-roam/v1/web";
import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState } from "react";
import { worded } from "../words.ts";
import { Asking } from "./asking-contract.ts";
import type { Asked, Matter, Reply, Said } from "./kept.ts";

const ASKED = ["open", "closed"] as const;
const NONE = { open: [], closed: [] } as const;

/** What agent `session` asks that is open, and what ended without an answer. */
export function useAsked(session: SessionId): { readonly open: readonly Asked[]; readonly closed: readonly Asked[] } {
	const hold = useHeld(Asking, { session }, ASKED);
	return hold.kind === "ready" ? hold.held.data : NONE;
}

const OPEN = ["open", "may"] as const;
/** The same for a card that only says what is asked: what is open, and whether this person may answer it. */
export function useOpenAsked(session: SessionId): { readonly open: readonly Asked[]; readonly may: boolean } {
	const hold = useHeld(Asking, { session }, OPEN);
	return hold.kind === "ready" ? hold.held.data : { open: NONE.open, may: false };
}

const BEGUN = ["drafts", "may"] as const;

/**
 * What the person has filled in of it, and whether they may answer; `undefined` until that is known. Read by itself: a
 * card of an agent that asks nothing has no use for it.
 */
export function useBegun(
	session: SessionId,
): { readonly drafts: readonly { readonly id: string; readonly reply: Reply }[]; readonly may: boolean } | undefined {
	const hold = useHeld(Asking, { session }, BEGUN);
	return hold.kind === "ready" ? hold.held.data : undefined;
}

type Context = Parameters<Parameters<ReturnType<typeof useHost>["root"]>[0]>[0];
type There = Reference<typeof Asking>;

/** How long one writes on before it is kept. */
const PAUSE = 300;

const same = (a: Reply | undefined, b: Reply) => JSON.stringify(a) === JSON.stringify(b);

const NOTHING: Said = { picks: [], words: "" };

/** What the person says to `asked`: as they fill it in here, else as it was `kept` by them, here or on another device. */
export function useReply({ id, session }: Asked, matter: Matter, kept: Reply | undefined) {
	const host = useHost();
	const { pending, error, run } = useAction();
	const [own, setOwn] = useState<Reply>();
	const empty = useMemo(() => ({ each: matter.questions.map(() => NOTHING), all: "" }), [matter]);
	const reply = own ?? kept ?? empty;
	/** What is written and not kept yet, and when that is done. */
	const due = useRef<{ readonly reply: Reply; readonly timer: ReturnType<typeof setTimeout> }>(undefined);
	const asks = useCallback(
		(call: (there: There, ctx: Context) => Promise<unknown>) =>
			host.root(async (ctx) => call(await ctx.get(Asking, { session }), ctx), BACKGROUND_CONTEXT),
		[host, session],
	);
	const keep = useEffectEvent(() => {
		const now = due.current;
		if (now !== undefined) {
			clearTimeout(now.timer);
			due.current = undefined;
			// Only the draft is lost, and it is on this page still.
			asks((there, ctx) => there.keep({ id, reply: now.reply }, ctx)).catch(() => undefined);
		}
	});
	useEffect(() => {
		const onLeave = () => keep();
		globalThis.addEventListener("pagehide", onLeave);
		return () => {
			globalThis.removeEventListener("pagehide", onLeave);
			onLeave();
		};
	}, []);
	const write = (next: Reply) => {
		setOwn(next);
		clearTimeout(due.current?.timer);
		due.current = {
			reply: next,
			timer: setTimeout(() => {
				const now = due.current;
				due.current = undefined;
				if (now !== undefined) {
					asks((there, ctx) => there.keep({ id, reply: now.reply }, ctx)).catch(() => undefined);
				}
			}, PAUSE),
		};
	};
	return {
		reply,
		write,
		/** Lets go of what was filled in here once it is kept: what is written in another window shows here then. */
		onLeft: () => {
			if (own !== undefined && same(kept, own)) {
				setOwn(undefined);
			}
		},
		pending,
		error: error === undefined ? undefined : worded(error),
		/** Sends it; `null`: skips what is open. Whether it was. */
		send: async (what: Reply | null) => {
			clearTimeout(due.current?.timer);
			due.current = undefined;
			const { kind } = await run(() => asks((there, ctx) => there.answer({ id, reply: what }, ctx)));
			if (kind === "done") {
				setOwn(undefined);
			}
			return kind === "done";
		},
	};
}

/** Puts away that a question of agent `session` was closed. */
export function useSeen(session: SessionId): (id: Asked["id"]) => void {
	const host = useHost();
	const { run } = useAction();
	return (id) => {
		void run(() =>
			host.root(async (ctx) => (await ctx.get(Asking, { session })).see({ id }, ctx), BACKGROUND_CONTEXT),
		);
	};
}
