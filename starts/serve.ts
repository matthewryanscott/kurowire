// Serves what a note begins with (`contract.ts`) to whoever may read it, and says it anew as somebody writes there.

import {
	allow,
	constant,
	deny,
	sleep,
	type ThingId,
	until,
	type WorkspaceId,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { DocumentKind } from "@earendil-works/pi-roam/v1/markdown-documents";
import { callerKey, Gives, ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import type { PluginHost, Root } from "../root.ts";
import { NoteStart } from "./contract.ts";
import { startOf } from "./words.ts";

/** While somebody writes it is said anew no more often than this, in milliseconds. */
const CALM = 1000;
const NOT_YOURS = deny("kurowire: this note isn't given to you");

/** Tells what note `thing` begins with, now and each time it was changed, until `root` ends. */
async function follow(
	note: { readonly workspace: WorkspaceId; readonly thing: ThingId },
	tell: (words: string) => void,
	root: Root,
): Promise<void> {
	const text = withTicks(await root.get(DocumentKind.contract, note as never), "read");
	if (text === undefined) {
		return;
	}
	while (true) {
		// Where the text stands is noted before it is read: what is written meanwhile is read next.
		const { lineage, first, rows } = text.text.value;
		// biome-ignore lint/performance/noAwaitInLoops: one after the other is what it is for.
		tell(startOf((await text.readText({}, root)).markdown));
		await sleep(CALM, root);
		await until(
			text.text,
			(now) => now.lineage !== lineage || now.first + now.rows.length !== first + rows.length,
			root,
		);
	}
}

export function serveStarts(host: PluginHost): void {
	host.serve(
		NoteStart,
		(note, _principal, _admitted, self) => {
			const words = self.writable<string | null>(null);
			const runtime = self.registry(ServerRuntime);
			const tell = (said: string) => words.set(said);
			self.onLive((ctx) => runAsServer(runtime.value.host, (root) => follow(note, tell, root), ctx));
			return { words: self.derive([words], ([now]) => now) };
		},
		{
			admit: ({ workspace, thing }, principal, self) => {
				if (principal.kind !== "person") {
					return constant(NOT_YOURS);
				}
				const { answers } = self.get(Gives, { workspace, callerKey: callerKey(principal) });
				return self.derive([answers], ([given]) => {
					const answer = Object.hasOwn(given, thing) ? given[thing] : undefined;
					return answer?.kind === DocumentKind.name && answer.ticks.includes("read") ? allow({}) : NOT_YOURS;
				});
			},
		},
	);
}
