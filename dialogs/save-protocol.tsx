// What is on the grid saved as a protocol.

import { Field, Input } from "@earendil-works/elanor-react";
import { useState } from "react";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { NAME_MAX } from "../shapes.ts";
import { Actions, Form, Frame, Submit, useCalls } from "./frame.tsx";

/** The most letters of what a protocol is for. */
const DESCRIPTION = 400;

/** Saves the cards that are selected, or all of the sector's. */
export function SaveProtocolDialog({ onClose }: { readonly onClose: () => void }) {
	const { data, sector, selected } = useKurowire();
	const here = [...data.agents, ...data.pins].filter((each) => each.sector === sector).map(({ id }): string => id);
	const { pending, error, run } = useCalls(onClose);
	const [written, setName] = useState("");
	const [description, setDescription] = useState("");
	const name = written.trim();
	const picked = here.filter((id) => selected.has(id));
	const ids = picked.length > 1 ? picked : here;
	const save = () =>
		run((edit, ctx) => edit.saveProtocol({ name, description: description.trim(), ids: [...ids] }, ctx), {
			say: `${name} saved for every grid`,
		});
	return (
		<Frame name="save-protocol" onClose={onClose} title="Save as protocol">
			<Form onSend={() => void save()} ready={name !== ""}>
				<p className={shared.muted}>
					{picked.length > 1 ? `The ${picked.length} cards you selected` : "Everything in this sector"}: roles,
					cells, notes with their words, uplinks and layout. Not conversations.
				</p>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input autoFocus={true} maxLength={NAME_MAX} onValueChange={setName} value={written} />
				</Field.Root>
				<Field.Root>
					<Field.Label>What it is for (optional)</Field.Label>
					<Input maxLength={DESCRIPTION} onValueChange={setDescription} value={description} />
				</Field.Root>
				<Actions error={ids.length === 0 ? "There is nothing in this sector to save" : error} onClose={onClose}>
					<Submit disabled={name === "" || ids.length === 0} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}
