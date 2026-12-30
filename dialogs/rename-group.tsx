// Another name for a group of notes, or on a phone for a sector: elsewhere that is written in its place.

import { Field, Input } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { clashOf } from "../board/names.ts";
import { useKurowire } from "../kurowire.ts";
import { NAME_MAX } from "../shapes.ts";
import { capital } from "../words.ts";
import { Over } from "./ask.tsx";
import { Actions, Form, Frame, Submit, useCaretFirst } from "./frame.tsx";

export function RenameGroupDialog({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
	const { acts, data } = useKurowire();
	const group = data.groups.find((each) => each.id === id);
	const [written, setName] = useState(group?.name ?? "");
	if (group === undefined) {
		return <Over name="rename-group" onClose={onClose} title="Rename the group" words="It is ungrouped by now." />;
	}
	const clash = clashOf(data, written.trim(), id);
	return (
		<Rename
			clash={clash === undefined ? undefined : `${capital(clash)}.`}
			name="rename-group"
			onClose={onClose}
			onRename={(name) => acts.renameGroup(id, name)}
			onWrite={setName}
			was={group.name}
			written={written}
		/>
	);
}

export function RenameSectorDialog({ id, onClose }: { readonly id: string; readonly onClose: () => void }) {
	const { acts, data } = useKurowire();
	const sector = data.sectors.find((each) => each.id === id);
	const [written, setName] = useState(sector?.name ?? "");
	return sector === undefined ? (
		<Over name="rename-sector" onClose={onClose} title="Rename the sector" words="It was closed meanwhile." />
	) : (
		<Rename
			clash={undefined}
			name="rename-sector"
			onClose={onClose}
			onRename={(name) => void acts.run((edit, ctx) => edit.updateSector({ id, name }, ctx))}
			onWrite={setName}
			was={sector.name}
			written={written}
		/>
	);
}

function Rename({
	name: handle,
	was,
	written,
	clash,
	onWrite,
	onRename,
	onClose,
}: {
	readonly name: string;
	readonly was: string;
	readonly written: string;
	/** Why it can't be called that. */
	readonly clash: string | undefined;
	readonly onWrite: (name: string) => void;
	readonly onRename: (name: string) => void;
	readonly onClose: () => void;
}) {
	const hasCaret = useCaretFirst();
	const name = written.trim();
	const ready = name !== "" && clash === undefined;
	return (
		<Frame low={true} name={handle} onClose={onClose} title={`Rename ${was}`}>
			<Form
				onSend={() => {
					onClose();
					onRename(name);
				}}
				ready={ready}
			>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoComplete="off"
						autoFocus={hasCaret}
						data-kurowire-field="name"
						maxLength={NAME_MAX}
						onFocus={(event) => event.target.select()}
						onValueChange={onWrite}
						value={written}
					/>
				</Field.Root>
				<Actions error={clash} onClose={onClose}>
					<Submit disabled={!ready} icon={<Does.Edit />}>
						Rename
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}
