// Hears from each session as it wakes. Most are on their grid or on none, and nothing is done.

import { allow, constant, deny } from "@earendil-works/pi-roam/v1";
import { ServerRuntime } from "@earendil-works/pi-roam/v1/server";
import { runAsServer } from "../as-server.ts";
import { Settling } from "../contract.ts";
import { settleOff } from "../ops/settling.ts";
import type { PluginHost } from "../root.ts";

export function serveSettling(host: PluginHost): void {
	host.serve(
		Settling,
		(_params, _principal, { session }, self) => {
			const runtime = self.registry(ServerRuntime);
			return {
				woke: async (_none, ctx) => {
					await runAsServer(runtime.value.host, (root) => settleOff(session, root), ctx);
					return null;
				},
			};
		},
		{
			admit: (_params, principal) =>
				constant(
					principal.kind === "worker"
						? allow({ session: principal.session })
						: deny("kurowire: for a session itself only"),
				),
		},
	);
}
