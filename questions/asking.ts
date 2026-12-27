// Serves what an agent asks (`asking-contract.ts`). Who may write to the agent may answer it.

import {
	allow,
	constant,
	deny,
	epochNow,
	forbidden,
	invalid,
	Request,
	reportError,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { callerKey, People, ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import type { PluginHost } from "../root.ts";
import { Asking } from "./asking-contract.ts";
import { ASKED_MAX, AskedStore } from "./store.ts";

export function serveAsking(host: PluginHost): void {
	host.serve(
		Asking,
		({ session }, principal, admitted, self) => {
			const person = principal.kind === "person" ? principal.person : undefined;
			const store = self.get(AskedStore, {});
			const runtime = self.registry(ServerRuntime);
			const open = self.liveQuery(store.asked.of, { session, live: true }, { first: ASKED_MAX });
			const drafts =
				person === undefined
					? undefined
					: self.liveQuery(store.drafts.of, { person, session }, { first: ASKED_MAX });
			const mayOf = () => {
				if (person === undefined || !admitted.may) {
					throw forbidden("kurowire: only who may write to this agent answers it");
				}
				return person;
			};
			return {
				open: self.derive([open], ([{ rows }]) => rows.filter(({ left }) => left.length > 0)),
				drafts: drafts === undefined ? self.derive([open], () => []) : self.derive([drafts], ([{ rows }]) => rows),
				may: constant(admitted.may),
				answer: async ({ id, reply }, ctx) => {
					const by = mayOf();
					const asked = await runAsServer(
						runtime.value.host,
						async (root) => {
							const { name } = (await (await root.get(People, {})).named({ person: by }, root)) ?? { name: "" };
							const at = epochNow();
							return (await root.get(AskedStore, {})).answer({ id, person: by, name, at, reply }, root);
						},
						ctx,
					);
					if (asked === null) {
						throw invalid("args", "kurowire: this was answered already, or taken back");
					}
					if (asked.left.length === 0) {
						// Pi asks no longer. The answer counts without it.
						try {
							const request = withTicks(await ctx.get(Request, { request: id }), "respond");
							await (reply === null
								? request?.decline({}, ctx)
								: request?.answer({ answer: { text: asked.sendings.at(-1)?.text ?? "" } }, ctx));
						} catch (error) {
							reportError("kurowire: closing a question in Pi's Inbox", error, ctx);
						}
					}
					return null;
				},
				keep: ({ id, reply }, ctx) => store.draft({ id, person: mayOf(), reply }, ctx),
			};
		},
		{
			admit: ({ session }, principal, self) =>
				self.derive([self.get(SessionAccess, { session, callerKey: callerKey(principal) }).answer], ([answer]) =>
					answer?.ticks.includes("read")
						? allow({ may: answer.ticks.includes("send") })
						: deny("kurowire: this session isn't given to you"),
				),
		},
	);
}
