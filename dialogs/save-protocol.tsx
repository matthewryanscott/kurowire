// What is on the grid saved as a protocol.

import { Field, Input } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { folded } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { DESCRIPTION_MAX } from "../settings/rename.tsx";
import { NAME_MAX, type Protocol } from "../shapes.ts";
import { Ask } from "./ask.tsx";
import { Actions, Form, Frame, Submit, useCalls, useCaretFirst } from "./frame.tsx";

/** Saves the cards that are selected, or all of the sector's. */
export function SaveProtocolDialog({
	protocols,
	onClose,
}: {
	readonly protocols: readonly Protocol[];
	readonly onClose: () => void;
}) {
	const hasCaret = useCaretFirst();
	const { data, sector, selected } = useKurowire();
	const here = [...data.agents, ...data.pins].filter((each) => each.sector === sector).map(({ id }): string => id);
	const { pending, error, run } = useCalls(onClose);
	const [written, setName] = useState("");
	const [description, setDescription] = useState("");
	const name = written.trim();
	const picked = here.filter((id) => selected.has(id));
	const ids = picked.length > 1 ? picked : here;
	const [isAsking, setAsking] = useState(false);
	/** The one that has the name: it is saved anew, once one says so. */
	const twin = protocols.find((each) => folded(each.name) === folded(name));
	const save = () => {
		setAsking(false);
		const of = {
			name,
			description: description.trim() || (twin?.description ?? ""),
			ids: [...ids],
			...(twin === undefined ? {} : { replaces: twin.id }),
		};
		void run((edit, ctx) => edit.saveProtocol(of, ctx), { say: `${name} saved for every grid` });
	};
	return (
		<Frame low={true} name="save-protocol" onClose={onClose} title="Save as protocol">
			<Form onSend={() => (twin === undefined ? save() : setAsking(true))} ready={name !== ""}>
				<p className={shared.muted}>
					{picked.length > 1 ? `The ${picked.length} cards you selected` : "Everything in this sector"}: roles,
					cells, notes with their words, uplinks and layout. Not conversations.
				</p>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input autoFocus={hasCaret} maxLength={NAME_MAX} onValueChange={setName} value={written} />
				</Field.Root>
				<Field.Root>
					<Field.Label>What it is for (optional)</Field.Label>
					<Input maxLength={DESCRIPTION_MAX} onValueChange={setDescription} value={description} />
				</Field.Root>
				<Actions error={ids.length === 0 ? "There is nothing in this sector to save" : error} onClose={onClose}>
					<Submit icon={<Does.SavePlan />} disabled={name === "" || ids.length === 0} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
			{isAsking && twin !== undefined ? (
				<Ask
					name="replace-protocol"
					onClose={() => setAsking(false)}
					onYes={save}
					title={`Replace the protocol “${twin.name}”?`}
					icon={<Does.SavePlan />}
					yes="Replace it"
				>
					<ul>
						<li>Every grid offers what you save now by that name, and not what was in it.</li>
						<li>Agents, cells and notes that came from it stay as they are.</li>
					</ul>
				</Ask>
			) : null}
		</Frame>
	);
}
