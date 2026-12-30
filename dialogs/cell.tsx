// A cell: made with who is in it from the start, or changed; what it is for, who leads it, what it reads.

import { Field, Input, TextArea } from "@earendil-works/elanor-react";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import { type ReactNode, useState } from "react";
import { Does } from "../action-icons.tsx";
import { calledFor, clashOf, freeName, takenOn } from "../board/names.ts";
import { notesOf } from "../board.ts";
import type { Point } from "../geometry.ts";
import shared from "../kurowire.module.css";
import { type Data, type Dialog, useKurowire } from "../kurowire.ts";
import { inTurn } from "../lists.ts";
import { asNew, type Start, startNew } from "../roles/drafts.ts";
import type { RolesHeld } from "../roles/held.ts";
import { RoleMenu } from "../roles/menu.tsx";
import { RolesWindow } from "../roles/window.tsx";
import { type Cell, GOAL_MAX, NAME_MAX, type Role } from "../shapes.ts";
import { useForget, useKept } from "../sheets/kept.tsx";
import { sure } from "../sure.ts";
import { capital } from "../words.ts";
import styles from "./dialogs.module.css";
import { Actions, Form, Frame, Submit, useCalls, useCaretFirst } from "./frame.tsx";
import { useHaving } from "./having.ts";

const HUES = ["blue", "violet", "green", "amber", "teal", "red"] as const;

export function CellDialog({
	dialog,
	...given
}: {
	readonly dialog: Extract<Dialog, { kind: "cell" }>;
	readonly onClose: () => void;
	readonly roles: RolesHeld;
}) {
	const { data } = useKurowire();
	const cell = data.cells.find(({ id }) => id === dialog.id);
	return cell === undefined ? <NewCell at={dialog.at} {...given} /> : <EditCell cell={cell} onClose={given.onClose} />;
}

/** What one says of a cell. `lead`: the operator that leads it; `""`: none. */
interface Draft extends Pick<Cell, "name" | "goal" | "hue"> {
	readonly lead: string;
	readonly notes: readonly string[];
}

function EditCell({ cell, onClose }: { readonly cell: Cell; readonly onClose: () => void }) {
	const { data } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const had = notesOf(data, cell.id).map(({ id }) => id);
	const [draft, setDraft] = useState<Draft>({
		name: cell.name,
		goal: cell.goal,
		hue: cell.hue,
		lead: cell.spawner ?? "",
		notes: had,
	});
	const name = draft.name.trim();
	const clash = clashOf(data, name, cell.id);
	const save = () =>
		run(async (edit, ctx) => {
			const spawner = leadOf(data, draft);
			await edit.updateCell(
				{
					id: cell.id,
					name,
					hue: draft.hue,
					goal: draft.goal.trim(),
					...(spawner === cell.spawner ? {} : { spawner }),
				},
				ctx,
			);
			const here = data.pins.filter((pin) => pin.sector === cell.sector).map(({ id }) => id);
			await inTurn(here, async (id) => {
				const [was, is] = [had.includes(id), draft.notes.includes(id)];
				if (is && !was) {
					await edit.link({ a: id, b: cell.id }, ctx);
				} else if (was && !is) {
					await edit.unlink({ a: id, b: cell.id }, ctx);
				}
			});
		});
	return (
		<Frame name="cell" onClose={onClose} title={`Edit ${cell.name}`}>
			<Form onSend={() => void save()} ready={name !== "" && clash === undefined}>
				<Fields draft={draft} onChange={setDraft} sector={cell.sector} />
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit icon={<Does.Save />} disabled={name === "" || clash !== undefined} pending={pending}>
						Save
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** The operator chosen to lead a cell, if it is still there. */
const leadOf = ({ agents }: Data, { lead }: Draft): SessionId | null =>
	agents.find(({ id, operator }) => operator && id === lead)?.id ?? null;

/** How many of each role are spawned with a cell, by the roles' ids. */
type Many = Readonly<Record<string, number>>;

function NewCell({
	at,
	onClose,
	roles,
}: {
	readonly at: Point | undefined;
	readonly onClose: () => void;
	readonly roles: RolesHeld;
}) {
	const { acts, data, sector } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const [draft, setDraft] = useKept<Draft>("cell", () => ({
		name: freeName(takenOn(data), "Cell"),
		goal: "",
		hue: sure(HUES[(data.cells.length + 1) % HUES.length]),
		lead: data.agents.find((agent) => agent.operator && agent.sector === sector)?.id ?? "",
		notes: [],
	}));
	const [spawned, setSpawned] = useKept<Many>("spawned", () => ({}));
	const [joined, setJoins] = useKept<readonly SessionId[]>("joins", () => []);
	// They may have left the grid since they were picked.
	const joins = joined.filter((id) => data.agents.some((agent) => agent.id === id));
	const notes = draft.notes.filter((id) => data.pins.some((pin) => pin.id === id));
	const forget = useForget();
	const name = draft.name.trim();
	const clash = clashOf(data, name);
	const make = async () => {
		let made: string | undefined;
		const done = await run(async (edit, ctx) => {
			const spawner = leadOf(data, draft);
			const { id } = await edit.makeCell(
				{
					name,
					hue: draft.hue,
					goal: draft.goal.trim(),
					members: [...joins],
					notes: [...notes],
					sector,
					...(spawner === null ? {} : { spawner }),
					...at,
				},
				ctx,
			);
			made = id;
			const crew = named(
				roles.offered.flatMap((role) => Array.from({ length: spawned[role.id] ?? 0 }, () => role)),
				[...takenOn(data), name],
			);
			await inTurn(crew, ({ called, role }) =>
				edit.addAgent({ name: called, role: role.name, brief: role.brief, sector, cell: id }, ctx),
			);
		});
		if (done && made !== undefined) {
			forget();
			acts.show(sector, made);
		}
	};
	const count = joins.length + Object.values(spawned).reduce((sum, each) => sum + each, 0);
	return (
		<Frame name="cell" onClose={onClose} title="New cell">
			<Form onSend={() => void make()} ready={name !== "" && clash === undefined}>
				<p className={shared.muted}>
					Agents who all reach each other, and whoever leads them. They can talk, and don't have to. A task you
					give the cell is answered by one of them for all.
				</p>
				<Fields draft={draft} onChange={setDraft} sector={sector}>
					<SpawnPicks onChange={setSpawned} roles={roles} spawned={spawned} />
					<JoinPicks joins={joins} onChange={setJoins} sector={sector} />
				</Fields>
				<Actions error={error ?? (clash && capital(clash))} onClose={onClose}>
					<Submit icon={<Does.Make />} disabled={name === "" || clash !== undefined} pending={pending}>
						{count === 0 ? "Make an empty cell" : `Make a cell of ${count}`}
					</Submit>
				</Actions>
			</Form>
		</Frame>
	);
}

/** Each of `roles` with a name nobody has yet, `taken` or among them. */
function named(roles: readonly Role[], taken: readonly string[]): { readonly called: string; readonly role: Role }[] {
	const names = [...taken];
	return roles.map((role) => {
		const called = calledFor(names, role.name);
		names.push(called);
		return { called, role };
	});
}

const toggled = <T extends string>(all: readonly T[], one: T): readonly T[] =>
	all.includes(one) ? all.filter((each) => each !== one) : [...all, one];

/** Its name, who leads it, what it is for, the notes it reads and its colour. `children`: who is in it from the start. */
function Fields({
	draft,
	sector,
	onChange,
	children,
}: {
	readonly draft: Draft;
	readonly sector: string;
	readonly onChange: (draft: Draft) => void;
	readonly children?: ReactNode;
}) {
	const hasCaret = useCaretFirst();
	const { data } = useKurowire();
	const { name, goal, hue, lead, notes } = draft;
	const pins = data.pins.filter((pin) => pin.sector === sector);
	return (
		<>
			<div className={styles.pair}>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoFocus={hasCaret}
						data-kurowire-field="cell"
						maxLength={NAME_MAX}
						onFocus={(event) => event.target.select()}
						onValueChange={(next) => onChange({ ...draft, name: next })}
						value={name}
					/>
				</Field.Root>
				<Field.Root>
					<Field.Label>Led by</Field.Label>
					<select
						className={styles.select}
						data-kurowire-field="lead"
						onChange={(event) => onChange({ ...draft, lead: event.target.value })}
						value={lead}
					>
						<option value="">You alone</option>
						{data.agents
							.filter((agent) => agent.operator)
							.map((agent) => (
								<option key={agent.id} value={agent.id}>
									{agent.name}
								</option>
							))}
					</select>
				</Field.Root>
			</div>
			<Field.Root>
				<Field.Label>What it is for</Field.Label>
				<TextArea
					data-kurowire-field="goal"
					maxLength={GOAL_MAX}
					onValueChange={(next) => onChange({ ...draft, goal: next })}
					placeholder="Find out why checkout is slow, and fix it"
					rows={2}
					value={goal}
				/>
			</Field.Root>
			{children}
			<Picks
				handle="cell-pin"
				of={pins}
				onPick={(id) => onChange({ ...draft, notes: toggled(notes, id) })}
				picked={notes}
				title="Notes all of it reads and edits"
			/>
			<fieldset aria-label="Colour" className={styles.hues}>
				{HUES.map((each) => (
					<button
						aria-label={each}
						aria-pressed={hue === each}
						data-hue={each}
						key={each}
						onClick={() => onChange({ ...draft, hue: each })}
						type="button"
					/>
				))}
			</fieldset>
		</>
	);
}

/** Any of `of`, each on or off; nothing where there are none. */
function Picks<T extends string>({
	title,
	of,
	picked,
	onPick,
	handle,
}: {
	readonly title: string;
	readonly of: readonly { readonly id: T; readonly name: string }[];
	readonly picked: readonly T[];
	readonly onPick: (id: T) => void;
	/** What finds each, as `data-kurowire-…`. */
	readonly handle: string;
}) {
	return of.length === 0 ? null : (
		<section className={styles.pick}>
			<b>{title}</b>
			<div className={styles.chips}>
				{of.map(({ id, name }) => (
					<button
						aria-pressed={picked.includes(id)}
						className={styles.chip}
						key={id}
						onClick={() => onPick(id)}
						type="button"
						{...{ [`data-kurowire-${handle}`]: name }}
					>
						{name}
					</button>
				))}
			</div>
		</section>
	);
}

/** Which agents of the sector go in it: those in no cell, and no operator. */
function JoinPicks({
	joins,
	sector,
	onChange,
}: {
	readonly joins: readonly SessionId[];
	readonly sector: string;
	readonly onChange: (joins: readonly SessionId[]) => void;
}) {
	const { data } = useKurowire();
	return (
		<Picks
			handle="cell-joins"
			of={data.agents.filter((agent) => agent.sector === sector && agent.cell === null && !agent.operator)}
			onPick={(id) => onChange(toggled(joins, id))}
			picked={joins}
			title="Take in from the grid"
		/>
	);
}

/** How many of each role are spawned in it: one more by the list or by its chip, one less by the sign beside that. */
function SpawnPicks({
	roles,
	spawned,
	onChange,
}: {
	readonly roles: RolesHeld;
	readonly spawned: Many;
	readonly onChange: (spawned: Many) => void;
}) {
	const [opened, setOpened] = useState<Start>();
	const having = useHaving();
	const add = (id: string, more: number) => onChange({ ...spawned, [id]: (spawned[id] ?? 0) + more });
	return (
		<section className={styles.pick}>
			<b>Spawn in it</b>
			<div className={styles.chips}>
				{roles.offered
					.filter(({ id }) => (spawned[id] ?? 0) > 0)
					.map(({ id, name }) => (
						<span className={styles.counted} data-on="" key={id}>
							<button
								aria-label={`Add a ${name}`}
								className={styles.chip}
								data-kurowire-cell-role={name}
								onClick={() => add(id, 1)}
								type="button"
							>
								<span className={styles.long} title={name}>
									{name}
								</span>
								<b>×{spawned[id]}</b>
							</button>
							<button
								aria-label={`One ${name} less`}
								className={styles.less}
								onClick={() => add(id, -1)}
								type="button"
							>
								−
							</button>
						</span>
					))}
				<RoleMenu
					button={
						<button className={styles.chip} data-kurowire-cell-roles="" type="button">
							Add an agent by role ▾
						</button>
					}
					inCell={true}
					onOpen={(name) => setOpened(name === undefined ? { id: undefined } : startNew(asNew({ name }, roles)))}
					onPick={({ id }) => add(id, 1)}
					roles={roles}
				/>
			</div>
			{opened === undefined ? null : (
				<RolesWindow having={having} onClose={() => setOpened(undefined)} roles={roles} start={opened} />
			)}
		</section>
	);
}
