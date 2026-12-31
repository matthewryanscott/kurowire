// The roles there are, to pick one from beside a button: what the dock spawns, and who comes in a new cell.

import { Popover, Search } from "@earendil-works/elanor-react";
import { type ReactElement, useId, useState } from "react";
import { Does } from "../action-icons.tsx";
import shared from "../kurowire.module.css";
import { isOfWord } from "../parts/composing.ts";
import { OPERATOR_HINT } from "../words.ts";
import type { RolesHeld } from "./held.ts";
import { search } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import { RoleList, rowId, STEPS, stepped } from "./list.tsx";
import styles from "./roles.module.css";

export function RoleMenu({
	button,
	roles,
	inCell = false,
	onOperator,
	onPick,
	onOpen,
}: {
	/** What opens it. */
	readonly button: ReactElement;
	readonly roles: RolesHeld;
	/** Whether it is for a cell, where nobody is an operator. */
	readonly inCell?: boolean;
	/** Takes an operator without a role; left out: it isn't offered. */
	readonly onOperator?: () => void;
	readonly onPick: (role: SeenRole) => void;
	/** Opens the roles; `name`: at a new one of that name. */
	readonly onOpen: (name?: string) => void;
}) {
	const [open, setOpen] = useState(false);
	return (
		<Popover.Root onOpenChange={setOpen} open={open}>
			<Popover.Trigger render={button} />
			<Popover.Portal>
				<Popover.Positioner align="start">
					<Popover.Popup
						aria-label="Roles"
						className={styles.menu}
						data-kurowire-look=""
						data-kurowire-role-menu=""
					>
						{onOperator === undefined ? null : (
							<button
								className={styles.bare}
								data-kurowire-bare-operator=""
								onClick={() => {
									setOpen(false);
									onOperator();
								}}
								type="button"
							>
								<b>Operator, without a role</b>
								<small>{OPERATOR_HINT}</small>
							</button>
						)}
						<Picking
							inCell={inCell}
							onOpen={(name) => {
								setOpen(false);
								onOpen(name);
							}}
							onPick={(role) => {
								setOpen(false);
								onPick(role);
							}}
							roles={roles}
						/>
					</Popover.Popup>
				</Popover.Positioner>
			</Popover.Portal>
		</Popover.Root>
	);
}

function Picking({
	roles,
	inCell,
	onPick,
	onOpen,
}: {
	readonly roles: RolesHeld;
	readonly inCell: boolean;
	readonly onPick: (role: SeenRole) => void;
	readonly onOpen: (name?: string) => void;
}) {
	const list = useId();
	const [query, setQuery] = useState("");
	const [moved, setMoved] = useState<string>();
	const { found, best } = search(offeredIn(roles, inCell), query);
	const ids = found.map(({ id }) => id);
	const active = moved !== undefined && ids.includes(moved) ? moved : best?.id;
	return (
		<>
			<Search
				aria-activedescendant={active === undefined ? undefined : rowId(list, active)}
				aria-controls={list}
				aria-label="Search roles"
				autoFocus={true}
				density="compact"
				onKeyDown={(event) => {
					if (isOfWord(event)) {
						return;
					}
					const step = STEPS[event.key];
					const role = found.find(({ id }) => id === active);
					if (step !== undefined) {
						setMoved(stepped(ids, active, step));
					} else if (event.key === "Enter" && role !== undefined) {
						onPick(role);
					} else {
						return;
					}
					event.preventDefault();
				}}
				onValueChange={(next) => {
					setQuery(next);
					setMoved(undefined);
				}}
				placeholder="Search roles"
				value={query}
			/>
			<RoleList
				active={active}
				follow={moved !== undefined || query !== ""}
				id={list}
				onPick={(id) => {
					const role = found.find((each) => each.id === id);
					if (role !== undefined) {
						onPick(role);
					}
				}}
				roles={roles}
				shown={found}
			>
				{found.length === 0 ? (
					<p className={styles.none}>{query === "" ? "There is no role yet" : "No role has that in it"}</p>
				) : null}
			</RoleList>
			<Foot name={found.length === 0 ? query.trim() : ""} onOpen={onOpen} roles={roles} />
		</>
	);
}

/** The roles for an agent, or for one in a cell: nobody spawns there, so one that says nothing else is none. */
export const offeredIn = ({ offered }: RolesHeld, inCell: boolean): readonly SeenRole[] =>
	inCell ? offered.filter(({ operator, brief }) => !operator || brief.trim() !== "") : offered;

/** The ways from a list to the roles themselves. `name`: what a new one is to be called, where it is written already. */
export function Foot({
	name,
	roles,
	onOpen,
	byKeys = true,
}: {
	readonly name: string;
	readonly roles: RolesHeld;
	readonly onOpen: (name?: string) => void;
	/** Whether Tab comes to them: not from a field whose list goes as one leaves it. */
	readonly byKeys?: boolean;
}) {
	const tabIndex = byKeys ? 0 : -1;
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: nothing to do here; a press just leaves the focus in the field, which else would shut the list.
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: as above.
		<div className={styles.popupFoot} onMouseDown={(event) => event.preventDefault()}>
			{roles.may.length === 0 ? null : (
				<button
					className={shared.textButton}
					data-kurowire-new-role=""
					onClick={() => onOpen(name)}
					tabIndex={tabIndex}
					type="button"
				>
					<Does.Make />
					<span className={styles.cut}>{name === "" ? "New role…" : `New role “${name}”…`}</span>
				</button>
			)}
			<button
				className={shared.textButton}
				data-kurowire-manage-roles=""
				onClick={() => onOpen()}
				tabIndex={tabIndex}
				type="button"
			>
				Manage roles…
			</button>
		</div>
	);
}
