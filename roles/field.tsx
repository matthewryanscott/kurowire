// Which role an agent has: written, or picked from those there are.

import { Input } from "@earendil-works/elanor-react";
import { ExpandMoreIcon } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useId, useState } from "react";
import { isOfWord } from "../parts/composing.ts";
import { NAME_MAX } from "../shapes.ts";
import type { RolesHeld } from "./held.ts";
import { named, search } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import { Option, PlaceTag, RoleList, rowId, STEPS, stepped } from "./list.tsx";
import { Foot, offeredIn } from "./menu.tsx";
import styles from "./roles.module.css";

/** The rows for a role that is that agent's alone, and for none. */
const [OWN, NO_ROLE] = ["own", "none"];

interface Given {
	readonly value: string;
	readonly roles: RolesHeld;
	/** Nobody in a cell is an operator. */
	readonly inCell: boolean;
	/** What is to be said of the text it has, where that isn't the saved role's. */
	readonly note: string | undefined;
	/** Gives it a role that is nobody else's; `""`: none. */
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
	const offered = offeredIn(roles, inCell);
	const known = named(value, offered);
	const words = typed?.trim() ?? "";
	const { found, best } = search(offered, words);
	const exact = named(words, offered);
	const isOwn = words !== "" && exact === undefined;
	const rows = [...found.map(({ id }) => id), ...(isOwn ? [OWN] : []), ...(words === "" ? [NO_ROLE] : [])];
	/** One whose name doesn't have what is written isn't what one means: then it is one of its own. */
	const meant = words === "" ? NO_ROLE : ((exact ?? best)?.id ?? OWN);
	const has = known?.id ?? (value === "" ? NO_ROLE : undefined);
	const marked = typed === undefined ? has : meant;
	const active = moved !== undefined && rows.includes(moved) ? moved : marked;
	const shut = () => {
		setOpen(false);
		setTyped(undefined);
		setMoved(undefined);
	};
	const take = (id: string | undefined) => {
		const role = found.find((each) => each.id === id);
		if (role !== undefined) {
			onPick(role);
		} else if (id === OWN || id === NO_ROLE) {
			onWrite(id === OWN ? words : "");
		}
		shut();
	};
	return {
		...{ open, typed, words, known, found, isOwn, active, shut, take },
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
		/** Left, it has the row that was marked, if one wrote or moved there. */
		leave: () => (typed === undefined && moved === undefined ? shut() : take(active)),
	};
}

export function RoleField(given: Given) {
	const { value, roles, note, onOpen } = given;
	const list = useId();
	const at = useWriting(given);
	const onKeyDown = (event: KeyboardEvent) => {
		if (isOfWord(event)) {
			return;
		}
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
				{at.typed === undefined ? <End known={at.known} note={note} /> : null}
				<ExpandMoreIcon />
			</span>
			{at.open ? (
				<div className={styles.popup}>
					<RoleList
						active={at.active}
						id={list}
						onPick={at.take}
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
						{at.words === "" ? (
							<Option id={rowId(list, NO_ROLE)} isActive={at.active === NO_ROLE} onPick={() => at.take(NO_ROLE)}>
								<span>
									<b className={styles.name}>No role</b>
								</span>
								<small>It does what you ask of it, and nothing else is said</small>
							</Option>
						) : null}
					</RoleList>
					<Foot
						byKeys={false}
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

/** Where the role is from, or what is to be said of the text the agent has. */
function End({ known, note }: { readonly known: SeenRole | undefined; readonly note: string | undefined }) {
	if (note !== undefined) {
		return <span className={styles.changed}>{note}</span>;
	}
	return known === undefined ? null : <PlaceTag at={known.at} />;
}
