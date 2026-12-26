// Who an agent is, as one says it: of a new one, of one there is, and of a session on its way to a grid.

import { Field, Input, TextArea } from "@earendil-works/elanor-react";
import { folded } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { type Agent, BRIEF_MAX, type Cell, NAME_MAX, type Role } from "../shapes.ts";
import styles from "./dialogs.module.css";
import { Toggle } from "./frame.tsx";

/** What one says of an agent. */
export type Draft = Pick<Agent, "name" | "role" | "brief" | "operator">;

/** The role `role` is written as, however it is written. */
export const roleOf = (role: string, roles: readonly Role[]) => roles.find(({ name }) => folded(name) === folded(role));
/** Nobody in a cell spawns, so nobody in one is an operator. */
export const offeredIn = (cell: Cell | undefined, roles: readonly Role[]) =>
	cell === undefined ? roles : roles.filter(({ operator }) => !operator);

/** Who an agent is: a role to pick or to write, its name, its brief, and whether it is an operator. */
export function Fields({
	draft: { name, role, brief, operator },
	cell,
	roles,
	onChange,
	onPick,
	note,
}: {
	readonly draft: Draft;
	readonly cell: Cell | undefined;
	readonly roles: readonly Role[];
	readonly onChange: (some: Partial<Draft>) => void;
	readonly onPick: (role: Role) => void;
	/** What is to be said of its name. */
	readonly note?: string | undefined;
}) {
	const known = roleOf(role, roles);
	return (
		<>
			<fieldset aria-label="Role" className={styles.chips}>
				{offeredIn(cell, roles).map((each) => (
					<button
						aria-pressed={known?.id === each.id}
						className={styles.chip}
						data-kurowire-role={each.name}
						key={each.id}
						onClick={() => onPick(each)}
						type="button"
					>
						{each.name}
					</button>
				))}
			</fieldset>
			<div className={styles.pair}>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoFocus={true}
						data-kurowire-field="name"
						maxLength={NAME_MAX}
						onFocus={(event) => event.target.select()}
						onValueChange={(next) => onChange({ name: next })}
						value={name}
					/>
				</Field.Root>
				<Field.Root>
					<Field.Label>Role</Field.Label>
					<Input
						data-kurowire-field="role"
						maxLength={NAME_MAX}
						onValueChange={(next) => onChange({ role: next })}
						value={role}
					/>
				</Field.Root>
			</div>
			{note === undefined ? null : (
				<p className={shared.muted} data-kurowire-name-note="">
					{note}
				</p>
			)}
			<Field.Root>
				<Field.Label>Brief</Field.Label>
				<TextArea
					data-kurowire-field="brief"
					maxLength={BRIEF_MAX}
					onValueChange={(next) => onChange({ brief: next })}
					placeholder="How it goes about things, in your words. It can stay empty."
					rows={5}
					value={brief}
				/>
			</Field.Root>
			{cell === undefined ? (
				<Toggle
					checked={operator}
					hint="Can spawn agents and arrange the grid: uplinks, cells, sectors. What it does with that is for its brief, and you, to say."
					label="Operator"
					name="operator"
					onChange={(next) => onChange({ operator: next })}
				/>
			) : (
				<p className={shared.muted}>
					It and the others in {cell.name} all reach each other. Nobody in a cell spawns agents.
				</p>
			)}
		</>
	);
}
