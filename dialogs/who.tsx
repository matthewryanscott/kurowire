// Who an agent is, as one says it: of a new one, of one there is, and of a session on its way to a grid.

import { Field, Input } from "@earendil-works/elanor-react";
import { Fragment, type ReactNode } from "react";
import shared from "../kurowire.module.css";
import { usePhone } from "../phone/form.ts";
import type { RolesHeld } from "../roles/held.ts";
import { RolePart } from "../roles/part.tsx";
import type { Having } from "../roles/window.tsx";
import { type Agent, type Cell, NAME_MAX, type Role } from "../shapes.ts";
import { OPERATOR_HINT, OPERATOR_SHORT } from "../words.ts";
import { Toggle } from "./frame.tsx";

/** What one says of an agent. */
export type Draft = Pick<Agent, "name" | "role" | "brief" | "operator">;

/** In which order one says it. With a thumb, what one mostly says comes first. */
const ORDER = ["role", "name", "operator", "first", "model"] as const;
const ON_PHONE = ["role", "first", "name", "model", "operator"] as const satisfies readonly (typeof ORDER)[number][];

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
	first,
	model,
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
	/** Of a new one: what it starts on, and its model. */
	readonly first?: ReactNode;
	readonly model?: ReactNode;
}) {
	const isPhone = usePhone();
	const order = isPhone ? ON_PHONE : ORDER;
	const each = {
		role: (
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
		),
		name: (
			<>
				<Field.Root>
					<Field.Label>Name</Field.Label>
					<Input
						autoComplete="off"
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
			</>
		),
		operator:
			cell === undefined ? (
				<Toggle
					checked={operator}
					hint={isPhone ? OPERATOR_SHORT : OPERATOR_HINT}
					label="Operator"
					name="operator"
					onChange={(next) => onChange({ operator: next })}
				/>
			) : (
				<p className={shared.muted}>
					It and the others in {cell.name} all reach each other. Nobody in a cell spawns agents, whatever their
					role.
				</p>
			),
		first,
		model,
	};
	return order.map((part) => <Fragment key={part}>{each[part]}</Fragment>);
}
