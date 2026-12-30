// A conversation as Pi keeps it, for the tests of what is read from one.
import type { ConversationView } from "@earendil-works/pi-roam/v1/web";

const usage = (totalTokens: number) => ({ totalTokens, input: 0, output: 0, cacheRead: 0, cacheWrite: 0 });
export const answer = (content: object[], { tokens = 0, at = 0, stopReason = "stop" } = {}) => ({
	kind: "pi.assistant",
	model: [{ role: "assistant", stopReason, content, usage: usage(tokens), timestamp: at }],
});
export const text = (words: string) => ({ type: "text", text: words });
export const call = (id: string, name: string, args: object = {}) => ({ type: "toolCall", id, name, arguments: args });
/** An input as the harness commits it: a sender block, then the words. */
export const input = (words: string, author: object, at = 0) => ({
	kind: "pi.harness.input",
	data: { author },
	model: [
		{
			role: "user",
			timestamp: at,
			content: [text(`<sender kind="${"kind" in author ? author.kind : ""}"/>`), text(words)],
		},
	],
});
export const GHOST = { kind: "person", person: "p", name: "Ghost" };
export const BOSS = { kind: "agent", session: "s", name: "Boss" };
export const KUROWIRE = { kind: "plugin", plugin: "pasevin.kurowire", name: "Kurowire" };
// Only what a glimpse reads.
export const view = (entries: object[], docs: object = {}) =>
	({ entries: entries.map((entry, id) => ({ id, ...entry })), docs }) as unknown as ConversationView;
