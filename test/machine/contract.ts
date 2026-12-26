// A second machine for the tests: this one again, as a machine of its own. `kit.ts` makes a plugin of this folder.

import { plugin } from "@earendil-works/pi-roam/v1";
import { Machine } from "@earendil-works/pi-roam/v1/environments";

export const machinePlugin = plugin("test.machine");

export const OtherMachine = machinePlugin.thing("other", {
	implements: Machine,
	version: 1,
	seed: { name: "Other machine", input: {} },
	ticks: {},
});
