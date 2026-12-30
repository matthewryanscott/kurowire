// The role of an agent on a phone: each a press, two lines of them that go off to the side. What it says stands below in a
// line, which a press opens to be written in.

import { EditIcon } from "@earendil-works/pi-roam/v1/web";
import { useId, useLayoutEffect, useRef } from "react";
import { Does } from "../action-icons.tsx";
import styles from "./chips.module.css";
import type { RolesHeld } from "./held.ts";
import type { SeenRole } from "./kept.ts";
import { offeredIn } from "./menu.tsx";

export function RoleChips({
	roles,
	inCell,
	picked,
	own,
	onPick,
	onNone,
	onNew,
}: {
	readonly roles: RolesHeld;
	readonly inCell: boolean;
	/** The one the agent has; `undefined`: none, or one of its own. */
	readonly picked: SeenRole | undefined;
	/** What it is called where it is of its own; `""`: it isn't. */
	readonly own: string;
	readonly onPick: (role: SeenRole) => void;
	/** Takes its role away. */
	readonly onNone: () => void;
	/** Opens the roles at a new one; left out: the person may keep none. */
	readonly onNew: (() => void) | undefined;
}) {
	const group = useId();
	const list = useRef<HTMLDivElement>(null);
	// One that is off to the side comes into sight as the sheet opens, and nothing moves as one picks.
	useLayoutEffect(() => {
		list.current?.querySelector("[data-on]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
	}, []);
	return (
		<div aria-label="Role" className={styles.chips} data-kurowire-role-chips="" ref={list} role="radiogroup">
			{own === "" ? null : <Chip group={group} isOn={true} name={own} onLeave={onNone} onPick={onNone} />}
			{offeredIn(roles, inCell).map((role) => (
				<Chip
					group={group}
					isOn={role.id === picked?.id}
					key={role.id}
					name={role.name}
					onLeave={onNone}
					onPick={() => onPick(role)}
				/>
			))}
			{onNew === undefined ? null : (
				<button className={styles.chip} data-kurowire-new-role="" onClick={onNew} type="button">
					<Does.Make />
					New role
				</button>
			)}
		</div>
	);
}

/** One of them. The one that is on is let go again by another press. */
const Chip = ({
	name,
	group,
	isOn,
	onPick,
	onLeave,
}: {
	readonly name: string;
	readonly group: string;
	readonly isOn: boolean;
	readonly onPick: () => void;
	readonly onLeave: () => void;
}) => (
	<label className={styles.chip} data-kurowire-role={name} data-on={isOn ? "" : undefined}>
		<input
			checked={isOn}
			name={group}
			onChange={onPick}
			onClick={() => (isOn ? onLeave() : undefined)}
			type="radio"
			value={name}
		/>
		{name}
	</label>
);

/** What it says, in a line that opens all of it. */
export const RoleSays = ({ words, onOpen }: { readonly words: string; readonly onOpen: () => void }) => (
	<button className={styles.says} data-kurowire-role-says="" onClick={onOpen} type="button">
		<span>{words}</span>
		<EditIcon />
	</button>
);
