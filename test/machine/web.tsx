// The tests' second machine on the page, by its name alone.

import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingPage } from "@earendil-works/pi-roam/v1/web";
import { OtherMachine } from "./contract.ts";

export default defineFacet((_host, self) => {
	thingPage(self, OtherMachine);
});
