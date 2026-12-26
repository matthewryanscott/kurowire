// The tests' second machine in a session: there to be named, no agent works on it.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingHarness } from "@earendil-works/pi-roam/v1/worker/harness";
import { OtherMachine } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingHarness(self, OtherMachine);
});
