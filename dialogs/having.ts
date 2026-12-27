// Who on the grid has a role, as its dialogs say it.

import { folded } from "../board/names.ts";
import { useKurowire } from "../kurowire.ts";
import type { Having } from "../roles/window.tsx";

export function useHaving(): Having {
	const { data } = useKurowire();
	return (role) => data.agents.filter((agent) => folded(agent.role) === folded(role)).map(({ name }) => name);
}
