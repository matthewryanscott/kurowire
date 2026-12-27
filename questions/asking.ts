// Serves what an agent asks (`asking-contract.ts`). Who may write to the agent may answer it.

import {
	allow,
	constant,
	deny,
	type EpochMs,
	epochNow,
	forbidden,
	invalid,
	Request,
	reportError,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { callerKey, People, ServerRuntime, SessionAccess } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import type { PluginHost, Root } from "../root.ts";
import { Asking } from "./asking-contract.ts";
import type { Asked, Matter } from "./kept.ts";
import { ASKED_MAX, AskedStore } from "./store.ts";

export function serveAsking(host: PluginHost): void {
	host.serve(
		Asking,
		({ session }, principal, admitted, self) => {
			const person = principal.kind === "person" ? principal.person : undefined;
			const store = self.get(AskedStore, {});
			const runtime = self.registry(ServerRuntime);
			const all = self.liveQuery(store.asked.since, { session, at: START }, { first: ASKED_MAX });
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
				open: self.derive([all], ([{ rows }]) => rows.filter(({ left }) => left.length > 0)),
				closed: self.derive([all], ([{ rows }]) => rows.filter((one) => one.closed !== null)),
				drafts: drafts === undefined ? self.derive([all], () => []) : self.derive([drafts], ([{ rows }]) => rows),
				may: constant(admitted.may),
				answer: async ({ id, reply }, ctx) => {
					const by = mayOf();
					const matter = await matterOf(id, ctx);
					const asked = await runAsServer(
						runtime.value.host,
						async (root) => {
							const { name } = (await (await root.get(People, {})).named({ person: by }, root)) ?? { name: "" };
							const at = epochNow();
							return (await root.get(AskedStore, {})).answer({ id, person: by, name, at, reply, matter }, root);
						},
						ctx,
					);
					if (asked === null) {
						throw invalid("args", "kurowire: this was answered already, or taken back");
					}
					if (asked.left.length === 0) {
						await settle(id, reply === null ? null : (asked.sendings.at(-1)?.text ?? ""), ctx);
					}
					return null;
				},
				see: ({ id }, ctx) => {
					mayOf();
					return store.see({ id }, ctx);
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

/** Before anything was asked. */
const START = 0 as EpochMs;

/** The questions of request `id`, as Pi has them for the person who asks for them. */
async function matterOf(id: Asked["id"], ctx: Root): Promise<Matter> {
	const view = await withTicks(await ctx.get(Request, { request: id }), "view")?.read({}, ctx);
	if (view?.available !== true) {
		throw forbidden("kurowire: Pi doesn't ask you this");
	}
	return view.input as Matter;
}

/** Tells Pi that request `id` is answered with `text`, or skipped where that is `null`. The answer counts without it. */
async function settle(id: Asked["id"], text: string | null, ctx: Root): Promise<void> {
	try {
		const request = withTicks(await ctx.get(Request, { request: id }), "respond");
		await (text === null ? request?.decline({}, ctx) : request?.answer({ answer: { text } }, ctx));
	} catch (error) {
		reportError("kurowire: closing a question in Pi's Inbox", error, ctx);
	}
}
