import { defineFacet } from "@earendil-works/pi-roam/v1";
import { thingServer } from "@earendil-works/pi-roam/v1/server";
import { View } from "./contract.ts";
export default defineFacet((host) => {
	thingServer(host, View, { implement: ({ self }) => ({ result: () => self.derive([], () => "Six items") }) });
});
