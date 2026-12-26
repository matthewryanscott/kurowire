// Tells the server that this session woke, on its worker. Before 0.15 a session that left its grid could stay with its
// messaging closed, in a folder that was gone, and nothing says which ones did. So each is looked at once it is used, and
// none is woken for that.

import { contribute, reportError } from "@earendil-works/pi-roam/v1";
import { WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { Settling } from "./contract.ts";
import { kurowirePlugin } from "./plugin.ts";
import type { PluginHost } from "./root.ts";

export function tellWoke(host: PluginHost): void {
	contribute(host, kurowirePlugin.id("waking"), (self) => {
		const runtime = self.registry(WorkerRuntime);
		self.onLive(async (ctx) => {
			try {
				await runtime.value.host.root(async (root) => (await root.get(Settling, {})).woke({}, root), ctx);
			} catch (error) {
				if (ctx.abortSignal?.aborted !== true) {
					reportError("kurowire: telling that a session woke", error, ctx);
				}
			}
		});
	});
}
