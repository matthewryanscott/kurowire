// Where agents, notes and groups go, on a phone: the other sectors, a press on one moves them there.

import { Frame } from "../dialogs/frame.tsx";
import { useKurowire } from "../kurowire.ts";
import { counted, firstOf } from "../words.ts";
import { OtherSectors } from "./sector-rows.tsx";

export function ToSectorSheet({ ids, onClose }: { readonly ids: readonly string[]; readonly onClose: () => void }) {
	const { acts, data } = useKurowire();
	const agents = data.agents.filter(({ id }) => ids.includes(id));
	const all = [...agents, ...data.groups, ...data.pins].filter(({ id }) => ids.includes(id));
	const [first] = all;
	const names = all.length > MANY ? counted(all.length, "card") : firstOf(all.map(({ name }) => name));
	return first === undefined ? null : (
		<Frame low={true} name="to-sector" onClose={onClose} title={`Move ${names} to`}>
			<OtherSectors
				from={first.sector}
				onPick={(sector) => {
					onClose();
					// It asks where somebody would change the folder in the middle of a run.
					if (agents.length > 0) {
						acts.move(
							agents.map(({ id }) => id),
							sector,
						);
					}
					if (all.length > agents.length) {
						acts.moveNotes(
							all.slice(agents.length).map(({ id }) => id),
							sector,
						);
					}
				}}
			/>
		</Frame>
	);
}
/** Up to how many they are said by name. */
const MANY = 2;
