// An agent: spawned with a role, a brief and a first message, or changed.

import { Field, TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { useState } from "react";
import { calledFor, clashOf, takenOn } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { type Dialog, useKurowire } from "../kurowire.ts";
import { isBuiltIn } from "../library.ts";
import type { Agent, Role } from "../shapes.ts";
import { capital, newKey } from "../words.ts";
import { Ask } from "./ask.tsx";
import styles from "./dialogs.module.css";
import { Actions, Form, Frame, Submit, sendOnEnter, useCalls } from "./frame.tsx";
import { type Draft, Fields, offeredIn, roleOf } from "./who.tsx";

type Asked = Extract<Dialog, { kind: "agent" }>;
type SaveRole = ((role: Role) => Promise<unknown>) | undefined;
interface Given {
	readonly onClose: () => void;
	readonly roles: readonly Role[];
	readonly saveRole: SaveRole;
}

export function AgentDialog({
	dialog,
	write,
	...given
}: Given & {
	readonly dialog: Asked;
	readonly write: (ids: readonly SessionId[], text: string) => Promise<void>;
}) {
	const { data } = useKurowire();
	const agent = data.agents.find((each) => each.id === dialog.id);
	return agent === undefined ? <Spawn dialog={dialog} write={write} {...given} /> : <Edit agent={agent} {...given} />;
}

/** What is written so far; `typed`: whether its name is one the person gave. Another role brings another name otherwise. */
function useDraft(start: Draft, typed: boolean, taken: readonly string[]) {
	const [draft, setDraft] = useState(start);
	const [named, setNamed] = useState(typed);
	const change = (some: Partial<Draft>) => {
		setDraft({ ...draft, ...some });
		setNamed(named || some.name !== undefined);
	};
	const pick = ({ name: role, brief, operator }: Role) =>
		setDraft({ name: named ? draft.name : calledFor(taken, role), role, brief, operator });
	const said = { ...draft, name: draft.name.trim(), role: draft.role.trim() };
	return { draft, said, change, pick };
}

function Edit({ agent, onClose, roles, saveRole }: Given & { readonly agent: Agent }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const { name, role, brief, operator } = agent;
	const { draft, said, change, pick } = useDraft({ name, role, brief, operator }, true, []);
	const cell = data.cells.find(({ id }) => id === agent.cell);
	const clash = clashOf(data, said.name, agent.id);
	const save = () => run((edit, ctx) => edit.updateAgent({ id: agent.id, ...said }, ctx));
	return (
		<Frame name="agent" onClose={onClose} title={`Edit ${name}`}>
			<Form onSend={() => void save()} ready={said.name !== "" && clash === undefined}>
				<Fields cell={cell} draft={draft} onChange={change} onPick={pick} roles={roles} />
				<SaveAsRole draft={said} roles={roles} save={saveRole} />
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit disabled={said.name === "" || clash !== undefined} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** The role a new agent starts with: the one asked for, an operator on an empty grid, else a builder. */
const firstRole = ({ role, cell }: Asked, roles: readonly Role[], isFirst: boolean): Role | undefined => {
	const wanted = role ?? (isFirst && cell === undefined ? "Operator" : "Builder");
	return roles.find(({ name }) => name === wanted);
};

function Spawn({
	dialog,
	onClose,
	roles,
	saveRole,
	write,
}: Given & { readonly dialog: Asked; readonly write: (ids: readonly SessionId[], text: string) => Promise<void> }) {
	const { acts, data, sector: shown, workspace } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const cell = data.cells.find(({ id }) => id === dialog.cell);
	const sector = cell?.sector ?? shown;
	const taken = takenOn(data);
	const start = firstRole(dialog, offeredIn(cell, roles), data.agents.length === 0);
	const { draft, said, change, pick } = useDraft(
		{
			name: calledFor(taken, start?.name ?? "Agent"),
			role: start?.name ?? "",
			brief: start?.brief ?? "",
			operator: start?.operator ?? false,
		},
		false,
		taken,
	);
	const clash = clashOf(data, said.name);
	const [first, setFirst] = useState("");
	const [model, setModel] = useState<ModelChoice | null>(null);
	const models = useSessionModels(workspace, "new");
	const spawn = async () => {
		let made: SessionId | undefined;
		const done = await run(async (edit, ctx) => {
			({ id: made } = await edit.addAgent(
				{
					...said,
					sector,
					...(cell === undefined ? {} : { cell: cell.id }),
					...(model === null ? {} : { model }),
					...dialog.at,
					...(dialog.linkTo === undefined ? {} : { linkTo: [dialog.linkTo] }),
				},
				ctx,
			));
		});
		if (!done || made === undefined) {
			return;
		}
		acts.show(sector, made);
		if (first.trim() !== "") {
			await write([made], first.trim());
		}
	};
	return (
		<Frame name="agent" onClose={onClose} title={`Spawn an agent${cell === undefined ? "" : ` in ${cell.name}`}`}>
			<Form onSend={() => void spawn()} ready={said.name !== "" && clash === undefined}>
				<Fields cell={cell} draft={draft} onChange={change} onPick={pick} roles={roles} />
				<Field.Root>
					<Field.Label>First message (optional)</Field.Label>
					<TextArea
						data-kurowire-field="first"
						onKeyDown={sendOnEnter}
						onValueChange={setFirst}
						placeholder="What should it start on?"
						rows={2}
						value={first}
					/>
				</Field.Root>
				<div className={styles.inline}>
					<span>Model</span>
					<ModelPicker
						models={models.kind === "ready" ? models.rows : undefined}
						onChange={setModel}
						onNone={() => setModel(null)}
						value={model}
					/>
					<span className={shared.muted}>{model === null ? "The project's own" : ""}</span>
				</div>
				<SaveAsRole draft={said} roles={roles} save={saveRole} />
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit disabled={said.name === "" || clash !== undefined} pending={pending}>
						Spawn agent
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** Offers to keep a role that isn't in the library as it is written here; asks before that is in the place of another. */
function SaveAsRole({
	draft: { role, brief, operator },
	roles,
	save,
}: {
	readonly draft: Draft;
	readonly roles: readonly Role[];
	readonly save: SaveRole;
}) {
	const { acts } = useKurowire();
	const [asking, setAsking] = useState(false);
	const known = roleOf(role, roles);
	if (save === undefined || role === "" || known?.brief === brief) {
		return null;
	}
	// One that comes with Kurowire stays as it is: this is another one of its name.
	const isOwn = known !== undefined && !isBuiltIn(known.id);
	const keep = async () => {
		setAsking(false);
		await save({ id: isOwn ? known.id : `role-${newKey()}`, name: role, brief, operator });
		acts.say(`${role} saved for every grid`);
	};
	return (
		<>
			<button className={shared.textButton} onClick={() => (isOwn ? setAsking(true) : void keep())} type="button">
				{isOwn ? `Replace the brief of “${role}” for every grid…` : `Save “${role}” with this brief for every grid`}
			</button>
			{asking && isOwn ? (
				<Ask
					name="replace"
					onClose={() => setAsking(false)}
					onYes={() => void keep()}
					title={`Replace the role “${role}”?`}
					yes="Replace role"
				>
					<ul>
						<li>Every grid offers it with the brief you wrote here, in every project.</li>
						<li>The brief it had is gone. There is no undo.</li>
						<li>Agents that have the role keep the brief they have.</li>
					</ul>
				</Ask>
			) : null}
		</>
	);
}
