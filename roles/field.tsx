// Which role an agent has: written, or picked from those there are.

import { Input } from "@earendil-works/elanor-react";
import { ExpandMoreIcon } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useId, useState } from "react";
import { NAME_MAX } from "../shapes.ts";
import type { RolesHeld } from "./held.ts";
import { named, search } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import { Option, PlaceTag, RoleList, rowId, STEPS, stepped } from "./list.tsx";
import { Foot } from "./menu.tsx";
import styles from "./roles.module.css";

/** The row for a role that is that agent's alone. */
const OWN = "own";

interface Given {
	readonly value: string;
	readonly roles: RolesHeld;
	/** Nobody in a cell is an operator. */
	readonly inCell: boolean;
	/** Whether the agent has another text than the saved role. */
	readonly isChanged: boolean;
	/** Gives it a role that is nobody else's. */
	readonly onWrite: (role: string) => void;
	readonly onPick: (role: SeenRole) => void;
	/** Opens the roles; `name`: at a new one of that name. */
	readonly onOpen: (name?: string) => void;
}

/** What is open and written in the field, and which of the rows the keys are on. */
function useWriting({ value, roles, inCell, onWrite, onPick }: Given) {
	const [open, setOpen] = useState(false);
	/** What is written over the role it has; `undefined`: nothing yet. */
	const [typed, setTyped] = useState<string>();
	const [moved, setMoved] = useState<string>();
	const offered = roles.offered.filter(({ operator }) => !(inCell && operator));
	const known = named(value, offered);
	const words = typed?.trim() ?? "";
	const { found, best } = search(offered, words);
	const exact = named(words, offered);
	const isOwn = words !== "" && exact === undefined;
	const rows = [...found.map(({ id }) => id), ...(isOwn ? [OWN] : [])];
	const first = typed === undefined ? known : (exact ?? best);
	const active = moved !== undefined && rows.includes(moved) ? moved : (first?.id ?? rows[0]);
	const shut = () => {
		setOpen(false);
		setTyped(undefined);
		setMoved(undefined);
	};
	const take = (id: string | undefined) => {
		const role = found.find((each) => each.id === id);
		if (role !== undefined) {
			onPick(role);
		} else if (id === OWN) {
			onWrite(words);
		}
		shut();
	};
	return {
		...{ open, typed, words, known, found, isOwn, active, shut, take },
		/** Whether the row the keys are on was moved to or searched for. */
		follow: moved !== undefined || typed !== undefined,
		show: () => setOpen(true),
		type: (next: string) => {
			setTyped(next);
			setMoved(undefined);
			setOpen(true);
		},
		step: (by: number) => {
			if (open) {
				setMoved(stepped(rows, active, by));
			}
			setOpen(true);
		},
		/** Left as it is written: a role there is, or one of its own. */
		leave: () => {
			if (exact !== undefined) {
				onPick(exact);
			} else if (isOwn) {
				onWrite(words);
			}
			shut();
		},
	};
}

export function RoleField(given: Given) {
	const { value, roles, isChanged, onOpen } = given;
	const list = useId();
	const at = useWriting(given);
	const onKeyDown = (event: KeyboardEvent) => {
		const step = STEPS[event.key];
		if (step !== undefined) {
			at.step(step);
		} else if (at.open && event.key === "Enter") {
			at.take(at.active);
		} else if (at.open && event.key === "Escape") {
			// The dialog it is in stays.
			event.stopPropagation();
			at.shut();
		} else {
			return;
		}
		event.preventDefault();
	};
	const known = at.typed === undefined ? at.known : undefined;
	return (
		<div className={styles.field}>
			<Input
				aria-activedescendant={at.open && at.active !== undefined ? rowId(list, at.active) : undefined}
				aria-autocomplete="list"
				aria-controls={at.open ? list : undefined}
				aria-expanded={at.open}
				aria-label="Role"
				autoFocus={true}
				data-kurowire-field="role"
				maxLength={NAME_MAX}
				onBlur={at.leave}
				onFocus={(event) => event.target.select()}
				onKeyDown={onKeyDown}
				onMouseDown={(event) => {
					if (!at.open) {
						// Its own would set the caret, and let go of the name one is to write over.
						event.preventDefault();
						event.currentTarget.focus();
						event.currentTarget.select();
						at.show();
					}
				}}
				onValueChange={at.type}
				placeholder="Pick one, or write your own"
				role="combobox"
				value={at.typed ?? value}
			/>
			<span className={styles.ends}>
				{known !== undefined && isChanged ? <span className={styles.changed}>Changed</span> : null}
				{known !== undefined && !isChanged ? <PlaceTag at={known.at} /> : null}
				<ExpandMoreIcon />
			</span>
			{at.open ? (
				<div className={styles.popup}>
					<RoleList
						active={at.active}
						follow={at.follow}
						id={list}
						onPick={({ id }) => at.take(id)}
						picked={at.known?.id}
						roles={roles}
						shown={at.found}
					>
						{at.isOwn ? (
							<Option id={rowId(list, OWN)} isActive={at.active === OWN} onPick={() => at.take(OWN)}>
								<span>
									<b className={styles.name}>“{at.words}”</b>
								</span>
								<small>A role for this agent only, for you to write</small>
							</Option>
						) : null}
					</RoleList>
					<Foot
						name={at.isOwn ? at.words : ""}
						onOpen={(name) => {
							at.shut();
							onOpen(name);
						}}
						roles={roles}
					/>
				</div>
			) : null}
		</div>
	);
}
