// The tests' second machine on the server: its files and commands are this one's.

import { tmpdir } from "node:os";
import { contribute, defineFacet, type FolderPath } from "@earendil-works/pi-roam/v1";
import { plainFetch } from "@earendil-works/pi-roam/v1/environments";
import { NodeExecutionEnv, thingServer } from "@earendil-works/pi-roam/v1/server";
import { MachineHosts, machineGone, machineStatus } from "@earendil-works/pi-roam/v1/server/environments";
import { machinePlugin, OtherMachine } from "./contract.ts";

export default defineFacet((host) => {
	thingServer(host, OtherMachine, {
		implement: ({ thing, self }) => ({ status: machineStatus(self, thing) }),
		deleted: machineGone,
	});
	contribute(host, machinePlugin.id("host"), (self) => {
		self.contribute(MachineHosts, {
			kind: OtherMachine.name,
			connect: async () => ({
				host: {
					env: new NodeExecutionEnv({ cwd: "/" }),
					home: tmpdir() as FolderPath,
					hidden: [],
					platform: "posix",
					uploads: tmpdir(),
					fetch: plainFetch,
				},
				close: () => undefined,
			}),
		});
	});
});
