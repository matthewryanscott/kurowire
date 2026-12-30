// The field one writes in to an agent nobody is with (`still.tsx`): Pi's own, without what belongs to its conversation. The
// caret in it has that come, so the agent's own field is there soon, with the same draft; what is sent before that waits
// for it. On a phone one writes in this one until it is sent.

import { type Context, type SessionId, uuidv7, withTicks } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { AgentConversation, COMPACT_COMMAND } from "@earendil-works/pi-roam/v1/sessions";
import { useHost } from "@earendil-works/pi-roam/v1/web";
import { Composer, type ComposerProps, TranscriptDock } from "@earendil-works/pi-roam/v1/web/transcript";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo } from "react";
import { useStill } from "../kurowire.ts";
import { DockedContext } from "../questions/dock.tsx";
import { keysDown } from "../writing.ts";
import { StillFooter } from "./still-footer.tsx";

/** What Pi's own field takes for a command: the agent then forgets all but a summary. */
const COMPACT = new RegExp(String.raw`^/${COMPACT_COMMAND}(?:\s+(?<how>[\s\S]*))?$`, "u");

type Send = ComposerProps["send"];
type Ctx = Parameters<Parameters<ReturnType<typeof useHost>["root"]>[0]>[0];
type Feed = Awaited<ReturnType<typeof feedOf>>;

const feedOf = (id: SessionId, main: ConversationKey, ctx: Ctx) =>
	ctx.get(AgentConversation, { session: id, conversation: main });

/** Sends `parts`, which say `text`, as Pi's own field does: a command for the agent's memory isn't said to it. */
async function submit(feed: Feed, text: string, [parts, { whenBusy, to }]: Readonly<Parameters<Send>>, ctx: Ctx) {
	const compact = COMPACT.exec(text);
	const configure = compact === null ? undefined : withTicks(feed, "configure");
	if (configure !== undefined) {
		const how = compact?.groups?.how?.trim() ?? "";
		await configure.compact(how === "" ? {} : { instructions: how }, ctx);
		return;
	}
	const sender = withTicks(feed, "send");
	if (sender === undefined) {
		throw new Error("You can't write to this agent any more");
	}
	await sender.submit({ parts: [...parts], whenBusy, to, requestId: uuidv7() }, ctx);
}

/** What has the focus while fields are drawn, and how many of them are. */
let kept: { readonly element: Element; fields: number } | undefined;

/**
 * Leaves the focus where it is as the field is drawn. Pi's takes it then, unless what has it is busy. Here one comes with each
 * card and for nobody: for each the browser laid out all of the page twice, once to take the focus and once to give it back.
 */
function useKeptFocus(): void {
	// All that are drawn at once do this first, and what Pi's field does comes after it.
	useLayoutEffect(() => {
		const { activeElement: element } = document;
		if (kept === undefined && element !== null && element.ariaBusy !== "true") {
			kept = { element, fields: 0 };
			element.ariaBusy = "true";
		}
		if (kept !== undefined) {
			kept.fields += 1;
		}
	}, []);
	useEffect(() => {
		if (kept === undefined) {
			return;
		}
		kept.fields -= 1;
		if (kept.fields === 0) {
			kept.element.ariaBusy = null;
			kept = undefined;
		}
	}, []);
}

export const Field = memo(function FieldView({
	id,
	main,
	cost,
	tokens,
	isPointed,
	stops,
	onSent,
}: {
	readonly id: SessionId;
	readonly main: ConversationKey;
	readonly cost: number;
	readonly tokens: number;
	/** Whether the agent works, and this person may stop it. */
	readonly stops: boolean;
	/** Whether what it runs on is seen: only on a card that is pointed at. */
	readonly isPointed: boolean;
	readonly onSent: (text: string) => void;
}) {
	const host = useHost();
	const { awake } = useStill();
	useKeptFocus();
	const where = useMemo(() => ({ workspace: id, session: id, conversation: main }), [id, main]);
	const send = useCallback<Send>(
		async (parts, how, context: Context) => {
			const text = parts.map((part) => (typeof part === "string" ? part : part.label)).join("");
			onSent(text);
			keysDown();
			const there = await awake.ask(id);
			// Whoever talks to the other people in this session says it to them: only Pi's own field knows.
			if (there?.querySelector("[data-composer-chat-mode='on']")) {
				throw new Error("This would go to the agent, and here you talk to the people. Send it once more");
			}
			await host.root(async (ctx) => submit(await feedOf(id, main, ctx), text, [parts, how, ctx], ctx), context);
		},
		[host, id, main, awake, onSent],
	);
	const footer = useMemo(
		() => (isPointed ? <StillFooter cost={cost} id={id} main={main} tokens={tokens} /> : undefined),
		[isPointed, cost, tokens, id, main],
	);
	const stop = useCallback(
		(context: Context) =>
			host.root(async (ctx) => withTicks(await feedOf(id, main, ctx), "stop")?.abort(ctx), context),
		[host, id, main],
	);
	return (
		<TranscriptDock>
			<DockedContext.Provider value={true}>
				<Composer
					draft={`${id}/${main}`}
					footer={footer}
					send={send}
					stop={stops ? stop : undefined}
					where={where}
				/>
			</DockedContext.Provider>
		</TranscriptDock>
	);
});
