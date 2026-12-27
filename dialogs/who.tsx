// Who an agent is, as one says it: of a new one, of one there is, and of a session on its way to a grid.

import { Field, Input } from "@earendil-works/elanor-react";
import shared from "../kurowire.module.css";
import type { RolesHeld } from "../roles/held.ts";
import { RolePart } from "../roles/part.tsx";
import type { Having } from "../roles/window.tsx";
import { type Agent, type Cell, NAME_MAX, type Role } from "../shapes.ts";
import { Toggle } from "./frame.tsx";

/** What one says of an agent. */
export type Draft = Pick<Agent, "name" | "role" | "brief" | "operator">;

/** Who an agent is: its role, its name, and whether it is an operator. */
export function Fields({
	draft: { name, role, brief, operator },
	cell,
	roles,
	isNew = false,
	having,
	onChange,
	onPick,
	note,
}: {
	readonly draft: Draft;
	readonly cell: Cell | undefined;
	readonly roles: RolesHeld;
	/** Whether it isn't there yet. */
	readonly isNew?: boolean;
	/** Who on the grid has a role already. */
	readonly having?: Having;
	readonly onChange: (some: Partial<Draft>) => void;
	readonly onPick: (role: Role) => void;
	/** What is to be said of its name. */
	readonly note?: string | undefined;
}) {
	return (
		<>
			<RolePart
				having={having}
				inCell={cell !== undefined}
				isNew={isNew}
				onChange={onChange}
				// Nobody in a cell spawns, whatever its role.
				onPick={(next) => onPick({ ...next, operator: next.operator && cell === undefined })}
				roles={roles}
				said={{ role, brief, operator }}
				who={name.trim()}
			/>
			<Field.Root>
				<Field.Label>Name</Field.Label>
				<Input
					data-kurowire-field="name"
					maxLength={NAME_MAX}
					onFocus={(event) => event.target.select()}
					onValueChange={(next) => onChange({ name: next })}
					value={name}
				/>
			</Field.Root>
			{note === undefined ? null : (
				<p className={shared.muted} data-kurowire-name-note="">
					{note}
				</p>
			)}
			{cell === undefined ? (
				<Toggle
					checked={operator}
					hint="Can spawn agents and arrange the grid: uplinks, cells, sectors. What it does with that is for its role, and you, to say."
					label="Operator"
					name="operator"
					onChange={(next) => onChange({ operator: next })}
				/>
			) : (
				<p className={shared.muted}>
					It and the others in {cell.name} all reach each other. Nobody in a cell spawns agents, whatever their
					role.
				</p>
			)}
		</>
	);
}
