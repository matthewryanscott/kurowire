// An agent: spawned with a role and a first message, or changed.

import { Field, TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import type { ModelChoice } from "@earendil-works/pi-roam/v1/harness";
import { ModelPicker, useSessionModels } from "@earendil-works/pi-roam/v1/web/providers";
import { Does } from "../action-icons.tsx";
import { calledFor, clashOf, takenOn } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { type Dialog, useKurowire } from "../kurowire.ts";
import { usePhone } from "../phone/form.ts";
import type { RolesHeld } from "../roles/held.ts";
import { named } from "../roles/here.ts";
import type { Agent, Role } from "../shapes.ts";
import { useForget, useKept } from "../sheets/kept.tsx";
import { PiRows } from "../sheets/row.tsx";
import { capital } from "../words.ts";
import styles from "./dialogs.module.css";
import { Actions, Form, Frame, Submit, sendOnEnter, useCalls } from "./frame.tsx";
import { useHaving } from "./having.ts";
import { type Draft, Fields } from "./who.tsx";

type Asked = Extract<Dialog, { kind: "agent" }>;
interface Given {
	readonly onClose: () => void;
	readonly roles: RolesHeld;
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

/**
 * What is written so far, `start` until something is; `typed`: whether its name is one the person gave. Another role
 * brings another name otherwise.
 */
function useDraft(start: Draft, typed: boolean, taken: readonly string[]) {
	const [written, setWritten] = useKept<Draft | undefined>("who", () => undefined);
	const [isNamed, setNamed] = useKept("named", () => typed);
	const draft = written ?? start;
	const change = (some: Partial<Draft>) => {
		setWritten({ ...draft, ...some });
		setNamed(isNamed || some.name !== undefined);
	};
	const pick = ({ name: role, brief, operator }: Role) =>
		setWritten({ name: isNamed ? draft.name : calledFor(taken, role), role, brief, operator });
	const said = { ...draft, name: draft.name.trim(), role: draft.role.trim() };
	return { draft, said, change, pick };
}

function Edit({ agent, onClose, roles }: Given & { readonly agent: Agent }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const having = useHaving();
	const { name, role, brief, operator } = agent;
	const { draft, said, change, pick } = useDraft({ name, role, brief, operator }, true, []);
	const cell = data.cells.find(({ id }) => id === agent.cell);
	const clash = clashOf(data, said.name, agent.id);
	const save = () => run((edit, ctx) => edit.updateAgent({ id: agent.id, ...said }, ctx));
	return (
		<Frame name="agent" onClose={onClose} title={`Edit ${name}`}>
			<Form onSend={() => void save()} ready={said.name !== "" && clash === undefined}>
				<Fields having={having} cell={cell} draft={draft} onChange={change} onPick={pick} roles={roles} />
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit icon={<Does.Save />} disabled={said.name === "" || clash !== undefined} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** The role a new agent starts with: the one asked for, or the one marked for that. An operator that is just that has none. */
const startOf = ({ role, operator = false }: Asked, { offered, first }: RolesHeld, isFirst: boolean) => {
	const unasked = operator || isFirst ? undefined : first;
	return role === undefined ? unasked : named(role, offered);
};

/** Whether a new agent starts as an operator: as its role or the person says, or as the first one, to bring others. */
const startsAsOperator = ({ operator = false }: Asked, role: Role | undefined, isFirst: boolean): boolean =>
	role?.operator ?? (operator || isFirst);

function Spawn({
	dialog,
	onClose,
	roles,
	write,
}: Given & { readonly dialog: Asked; readonly write: (ids: readonly SessionId[], text: string) => Promise<void> }) {
	const { acts, data, sector: shown } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const cell = data.cells.find(({ id }) => id === dialog.cell);
	const sector = cell?.sector ?? shown;
	const taken = takenOn(data);
	const isFirst = cell === undefined && data.agents.length === 0;
	const start = startOf(dialog, roles, isFirst);
	const isOperator = cell === undefined && startsAsOperator(dialog, start, isFirst);
	const { draft, said, change, pick } = useDraft(
		{
			name: calledFor(taken, start?.name ?? (isOperator ? "Operator" : "Agent")),
			role: start?.name ?? "",
			brief: start?.brief ?? "",
			operator: isOperator,
		},
		false,
		taken,
	);
	const having = useHaving();
	const clash = clashOf(data, said.name);
	const [first, setFirst] = useKept("first", () => "");
	const [model, setModel] = useKept<ModelChoice | null>("model", () => null);
	const forget = useForget();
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
		forget();
		acts.show(sector, made);
		if (first.trim() !== "") {
			await write([made], first.trim());
		}
	};
	return (
		<Frame name="agent" onClose={onClose} title={`Spawn an agent${cell === undefined ? "" : ` in ${cell.name}`}`}>
			<Form onSend={() => void spawn()} ready={said.name !== "" && clash === undefined}>
				<Fields
					having={having}
					cell={cell}
					draft={draft}
					first={<First onSay={setFirst} words={first} />}
					isNew={true}
					model={<Model onPick={setModel} picked={model} />}
					onChange={change}
					onPick={pick}
					roles={roles}
				/>
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit icon={<Does.Make />} disabled={said.name === "" || clash !== undefined} pending={pending}>
						Spawn agent
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

const FIRST = { label: "First message (optional)", placeholder: "What should it start on?", rows: 2 };
const FIRST_ON_PHONE = { label: "What should it start on?", placeholder: "It can wait, too", rows: 3 };
/** What it is told as it comes. */
function First({ words, onSay }: { readonly words: string; readonly onSay: (words: string) => void }) {
	const { label, ...field } = usePhone() ? FIRST_ON_PHONE : FIRST;
	return (
		<Field.Root>
			<Field.Label>{label}</Field.Label>
			<TextArea data-kurowire-field="first" onKeyDown={sendOnEnter} onValueChange={onSay} value={words} {...field} />
		</Field.Root>
	);
}

/** What it runs on. */
function Model({
	picked,
	onPick,
}: {
	readonly picked: ModelChoice | null;
	readonly onPick: (model: ModelChoice | null) => void;
}) {
	const { workspace } = useKurowire();
	const isPhone = usePhone();
	const models = useSessionModels(workspace, "new");
	const picker = (
		<ModelPicker
			models={models.kind === "ready" ? models.rows : undefined}
			onChange={onPick}
			onNone={() => onPick(null)}
			value={picked}
			variant={isPhone ? "rows" : "field"}
		/>
	);
	const own = picked === null ? "The project's own" : "";
	if (isPhone) {
		return <PiRows says={own === "" ? undefined : { name: "Model", line: own }}>{picker}</PiRows>;
	}
	return (
		<div className={styles.inline}>
			<span>Model</span>
			{picker}
			<span className={shared.muted}>{own}</span>
		</div>
	);
}
