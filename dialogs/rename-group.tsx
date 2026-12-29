// Another name for a group of notes.

import { Field, Input } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { clashOf } from "../board/names.ts";
import { useKurowire } from "../kurowire.ts";
import { NAME_MAX } from "../shapes.ts";
import { capital } from "../words.ts";
import { Over } from "./ask.tsx";
import { Actions, Form, Frame, Submit } from "./frame.tsx";

export function RenameGroupDialog({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
	const { acts, data } = useKurowire();
	const group = data.groups.find((each) => each.id === id);
	const [written, setName] = useState(group?.name ?? "");
	if (group === undefined) {
		return <Over name="rename-group" onClose={onClose} title="Rename the group" words="It is ungrouped by now." />;
	}
	const name = written.trim();
	const clash = clashOf(data, name, id);
	const ready = name !== "" && clash === undefined;
	return (
		<Frame name="rename-group" onClose={onClose} title={`Rename ${group.name}`}>
			<Form
				onSend={() => {
					onClose();
					acts.renameGroup(id, name);
				}}
				ready={ready}
			>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoFocus={true}
						data-kurowire-field="name"
						maxLength={NAME_MAX}
						onFocus={(event) => event.target.select()}
						onValueChange={setName}
						value={written}
					/>
				</Field.Root>
				<Actions error={clash === undefined ? undefined : `${capital(clash)}.`} onClose={onClose}>
					<Submit disabled={!ready} icon={<Does.Edit />}>
						Rename
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}
