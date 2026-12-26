// Which grid a session is on, told to a person who has access to it.

import { allow, callerKeyOf, constant, deny } from "@earendil-works/pi-roam/v1";
import { ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import { Whereabouts } from "../contract.ts";
import { whereAre } from "../ops/whereabouts.ts";
import type { PluginHost } from "../root.ts";

export function serveWhereabouts(host: PluginHost): void {
	host.serve(
		Whereabouts,
		(_params, principal, _admitted, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				of: ({ sessions }, ctx) =>
					runAsServer(
						runtime.value.host,
						async (root) => {
							if (principal.kind !== "person") {
								return [];
							}
							const caller = { kind: "person", person: principal.person } as const;
							const things = await root.get(Things, {});
							const found = await whereAre(sessions, undefined, caller, root);
							const seen = await Promise.all(
								found.map(({ session }) =>
									things.answerOf(
										{ workspace: session, thing: session, callerKey: callerKeyOf(caller) },
										root,
									),
								),
							);
							return found.filter((_one, at) => seen[at] !== null);
						},
						ctx,
					),
			};
		},
		{
			admit: (_params, principal) =>
				constant(principal.kind === "person" ? allow({}) : deny("kurowire: for a person only")),
		},
	);
}
