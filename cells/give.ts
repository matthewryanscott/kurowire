// Something for a cell to do, given to it as one: whoever of it has nothing to do gets it, and answers for all.

import type { SessionId } from "@earendil-works/pi-roam/v1";
import { asOne } from "../briefing.ts";
import type { Acts, Kurowire } from "../kurowire.ts";
import type { Agent } from "../shapes.ts";

export function giveAsOne(
	{ acts, statuses }: Pick<Kurowire, "statuses"> & { readonly acts: Pick<Acts, "say" | "show" | "tell"> },
	name: string,
	agents: readonly Agent[],
	text: string,
): Promise<void> {
	const voice = agents.find(({ id }) => statuses.of(id).activity !== "working") ?? agents[0];
	if (voice === undefined) {
		return Promise.resolve();
	}
	const mates = agents.filter((agent) => agent !== voice).map((agent) => agent.name);
	const ids: readonly SessionId[] = [voice.id];
	acts.say(`${voice.name} answers for ${name}`, () => acts.show(voice.sector, voice.id), "Show");
	return acts.tell(ids, mates.length === 0 ? text : `${asOne(name, mates)}\n\n${text}`);
}
