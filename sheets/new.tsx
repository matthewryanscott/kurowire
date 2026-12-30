// Whatever can be made, in one sheet: an agent, a note, a cell, each asked for as everywhere else (`dialogs/`), and the ways
// to all the rest. What was written in one is still there when one comes back to it.

import { LayersIcon, ViewAgendaIcon } from "@earendil-works/pi-roam/v1/web";
import { type ComponentProps, type ReactNode, useState } from "react";
import { AgentDialog } from "../dialogs/agent.tsx";
import { CellDialog } from "../dialogs/cell.tsx";
import { Choice, Frame } from "../dialogs/frame.tsx";
import { NoteDialog } from "../dialogs/note.tsx";
import { SectorIcon } from "../icons.tsx";
import { type Dialog, type NewPart, useKurowire } from "../kurowire.ts";
import type { RolesHeld } from "../roles/held.ts";
import { SheetPart } from "./frame.tsx";
import { Keeps } from "./kept.tsx";
import { Row, Rows } from "./row.tsx";

const PARTS = [
	["agent", "Agent"],
	["note", "Note"],
	["cell", "Cell"],
	["other", "Other"],
] as const satisfies readonly (readonly [NewPart, string])[];

export function NewSheet({
	dialog: { part = "agent", at },
	roles,
	write,
	onClose,
}: {
	readonly dialog: Extract<Dialog, { kind: "new" }>;
	readonly roles: RolesHeld;
	readonly write: ComponentProps<typeof AgentDialog>["write"];
	readonly onClose: () => void;
}) {
	const [shown, setShown] = useState(part);
	const [seen, setSeen] = useState<ReadonlySet<NewPart>>(new Set([part]));
	const show = (next: NewPart) => {
		setSeen(new Set([...seen, next]));
		setShown(next);
	};
	const where = at === undefined ? {} : { at };
	const parts: Readonly<Record<NewPart, () => ReactNode>> = {
		agent: () => <AgentDialog dialog={{ kind: "agent", ...where }} onClose={onClose} roles={roles} write={write} />,
		note: () => <NoteDialog dialog={{ kind: "note", ...where }} onClose={onClose} />,
		cell: () => <CellDialog dialog={{ kind: "cell", ...where }} onClose={onClose} roles={roles} />,
		other: () => <Other at={at} />,
	};
	return (
		<Frame
			name="new"
			onClose={onClose}
			parts={<Choice handle="new-part" label="What is new" of={PARTS} onPick={show} value={shown} />}
			title="New"
		>
			{PARTS.filter(([each]) => seen.has(each)).map(([each]) => (
				<SheetPart isShown={each === shown} key={each}>
					<Keeps of={each}>{parts[each]()}</Keeps>
				</SheetPart>
			))}
		</Frame>
	);
}

/** What comes from somewhere else, or is a grid of its own. */
function Other({ at }: { readonly at: Extract<Dialog, { kind: "new" }>["at"] }) {
	const { acts } = useKurowire();
	return (
		<Rows>
			<Row
				handle={{ "data-kurowire-protocols": "" }}
				icon={<ViewAgendaIcon />}
				leads={true}
				line="A crew with its roles and uplinks, all at once"
				name="From a protocol"
				onPress={() => acts.open({ kind: "settings", at: "protocols" })}
			/>
			<Row
				icon={<LayersIcon />}
				leads={true}
				line="A session or a document of this project"
				name="Something already here"
				onPress={() => acts.open({ kind: "existing", ...(at === undefined ? {} : { at }) })}
			/>
			<Row
				icon={<SectorIcon />}
				leads={true}
				line="Another grid of this project, with a branch of its own if you like"
				name="Sector"
				onPress={() => acts.open({ kind: "sector" })}
			/>
		</Rows>
	);
}
