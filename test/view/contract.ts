// Only the card contract. No storage or query engine.
import { plugin, str, viewer } from "@earendil-works/pi-roam/v1";
export const fixture = plugin("matthewryanscott.databases");
export const messages = fixture.messages({ en: { view: "View" } });
export const View = fixture.thing("view", {
	version: 1,
	state: { result: str() },
	ticks: { read: { label: messages.message("view"), atLeast: viewer, for: "people", gives: ["result"] } },
});
