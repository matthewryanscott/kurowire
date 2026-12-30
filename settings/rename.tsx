// What a protocol is called and what it is for. Who is in it is changed on a grid, and saved from there under its name.

import { Field, Input } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { folded } from "../board/names.ts";
import { Actions, type Context, Form, Frame, Submit, useCaretFirst } from "../dialogs/frame.tsx";
import { useLeaving } from "../dialogs/leaving.tsx";
import { NAME_MAX, type Protocol } from "../shapes.ts";
import { worded } from "../words.ts";

/** The most letters of what a protocol is for. */
export const DESCRIPTION_MAX = 400;

export function RenameProtocol({
	plan,
	protocols,
	onSave,
	onClose,
}: {
	readonly plan: Protocol;
	readonly protocols: readonly Protocol[];
	readonly onSave: (plan: Protocol, ctx: Context) => Promise<unknown>;
	readonly onClose: () => void;
}) {
	const hasCaret = useCaretFirst();
	const { pending, error, run } = useAction();
	const [written, setName] = useState(plan.name);
	const [description, setDescription] = useState(plan.description);
	const name = written.trim();
	const twin = protocols.find((each) => each.id !== plan.id && folded(each.name) === folded(name));
	const isReady = name !== "" && twin === undefined;
	const isChanged = name !== plan.name || description.trim() !== plan.description;
	const { leave, question } = useLeaving({
		unsaved: () => (isChanged ? [plan.name] : []),
		drop: () => undefined,
		onClose,
	});
	const save = async () => {
		const { kind } = await run((ctx) => onSave({ ...plan, name, description: description.trim() }, ctx));
		if (kind === "done") {
			onClose();
		}
	};
	const refused = error === undefined ? undefined : worded(error);
	return (
		<Frame low={true} name="rename-protocol" onClose={() => leave()} title={`Rename ${plan.name}`}>
			<Form onSend={() => void save()} ready={isReady}>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoFocus={hasCaret}
						data-kurowire-field="protocol-name"
						maxLength={NAME_MAX}
						onValueChange={setName}
						value={written}
					/>
				</Field.Root>
				<Field.Root>
					<Field.Label>What it is for (optional)</Field.Label>
					<Input
						data-kurowire-field="protocol-for"
						maxLength={DESCRIPTION_MAX}
						onValueChange={setDescription}
						value={description}
					/>
				</Field.Root>
				<p>To change who is in it, put it on a grid, change it there, and save it again under its name.</p>
				<Actions
					error={twin === undefined ? refused : `There is a protocol named ${twin.name} already`}
					onClose={() => leave()}
				>
					<Submit icon={<Does.Save />} disabled={!isReady} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
			{question}
		</Frame>
	);
}
