// The role of an agent, as one thing: which it is and what it says, to pick, to write, and to change for this agent alone.

import { TextArea } from "@earendil-works/elanor-react";
import { type ReactNode, useState } from "react";
import { folded } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { usePhone } from "../phone/form.ts";
import { BRIEF_MAX, type Role } from "../shapes.ts";
import chips from "./chips.module.css";
import { RoleChips, RoleSays } from "./chips.tsx";
import { asNew, type Draft, type Start, startNew } from "./drafts.ts";
import { RoleField } from "./field.tsx";
import type { RolesHeld } from "./held.ts";
import { gist, markOf, named } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import styles from "./roles.module.css";
import { type Having, RolesWindow } from "./window.tsx";

/** What an agent has of a role: its name, and what it says to that agent. */
type Said = Pick<Role, "brief" | "operator"> & { readonly role: string };
/** What the roles are opened for: to look at them, or for a role this agent gets. */
type Opened = Start & { readonly isForAgent: boolean };

interface Given {
	readonly said: Said;
	/** What the agent is called. */
	readonly who: string;
	/** Whether it isn't there yet. */
	readonly isNew: boolean;
	readonly inCell: boolean;
	readonly roles: RolesHeld;
	readonly having?: Having | undefined;
	readonly onPick: (role: Role) => void;
	readonly onChange: (some: Partial<Said>) => void;
}

/** How what an agent has stands to the saved roles. */
type Standing = "none" | "own" | "deleted" | "same" | "earlier" | "changed";

function standingOf({ role, brief }: Said, saved: SeenRole | undefined, { gone }: RolesHeld): Standing {
	if (saved?.brief === brief) {
		return "same";
	}
	// A default may stand by the name of one that was deleted.
	const isOne = (each: SeenRole) => folded(each.name) === folded(role) && each.brief === brief;
	if (brief !== "" && gone.some(isOne)) {
		return "deleted";
	}
	if (saved === undefined) {
		return role === "" ? "none" : "own";
	}
	return saved.past.includes(markOf(brief)) ? "earlier" : "changed";
}

/** The saved role an agent has, and what was written for it and gave way to another role: all of that can be had again. */
function useRole({ said, roles, onPick, onChange }: Given) {
	const { role, brief } = said;
	const [written, setWritten] = useState<readonly string[]>([]);
	/** The saved role it had before it got one of its own. */
	const [former, setFormer] = useState<Role>();
	const saved = named(role, roles.offered);
	const standing = standingOf(said, saved, roles);
	/** What isn't from the role it has stays: to be an operator is a switch. */
	const still = said.operator && saved?.operator !== true;
	/** What is written now, kept as something else takes its place. */
	const kept = (next: string, all = written) =>
		brief.trim() === "" || standing === "same" || next === brief || all.includes(brief) ? all : [...all, brief];
	return {
		saved,
		standing,
		/** Whether it hasn't what is saved under its name. */
		isOther: saved !== undefined && standing !== "same",
		former,
		hasWritten: written.length > 0,
		pick: (next: Role) => {
			setWritten(kept(next.brief));
			setFormer(undefined);
			onPick(next);
		},
		/** A role of its own has a text of its own: that of the one it had is there to start from. */
		write: (name: string) => {
			if (name === "") {
				setWritten(kept(""));
				setFormer(undefined);
				onChange({ role: "", brief: "", operator: still });
			} else if (standing === "same") {
				setFormer(brief === "" ? undefined : saved);
				onChange({ role: name, brief: "", operator: still });
			} else {
				onChange({ role: name });
			}
		},
		type: (text: string) => {
			setFormer(undefined);
			onChange({ brief: text });
		},
		bringBack: () => {
			const last = written.at(-1) ?? "";
			setWritten(kept(last, written.slice(0, -1)));
			setFormer(undefined);
			onChange({ brief: last });
		},
	};
}

/** What stands beside the role's name, where the agent hasn't what is saved. */
const NOTES: Partial<Readonly<Record<Standing, string>>> = {
	changed: "Changed",
	earlier: "Earlier",
	deleted: "Deleted",
};

export function RolePart(given: Given) {
	const { said, inCell, roles, having, onPick } = given;
	const its = useRole(given);
	const isPhone = usePhone();
	const [opened, setOpened] = useState<Opened>();
	const open = (name?: string) =>
		setOpened(
			name === undefined
				? { id: its.saved?.id, isForAgent: false }
				: { ...startNew(asNew({ name }, roles)), isForAgent: true },
		);
	const words = (rows: number) => (
		<TextArea
			aria-label={`What ${said.role || "the role"} says`}
			data-kurowire-field="role-says"
			maxLength={BRIEF_MAX}
			onValueChange={its.type}
			placeholder="What it does, and how it goes about it. It can stay empty."
			rows={rows}
			value={said.brief}
		/>
	);
	const foot = <Origin {...given} its={its} onOpen={(start) => setOpened({ ...start, isForAgent: true })} />;
	return (
		<section className={styles.part}>
			{isPhone ? (
				<OnPhone foot={foot} given={given} its={its} onNew={() => open("")} words={words} />
			) : (
				<>
					<b>Role</b>
					<div className={styles.box} data-changed={its.isOther ? "" : undefined}>
						<RoleField
							inCell={inCell}
							note={NOTES[its.standing]}
							onOpen={open}
							onPick={its.pick}
							onWrite={its.write}
							roles={roles}
							value={said.role}
						/>
						{words(LINES)}
						{foot}
					</div>
				</>
			)}
			{opened === undefined ? null : (
				<RolesWindow
					having={having}
					onClose={() => setOpened(undefined)}
					onUse={opened.isForAgent ? onPick : undefined}
					roles={roles}
					start={opened}
				/>
			)}
		</section>
	);
}
type Its = ReturnType<typeof useRole>;

/** How many lines of what a role says are seen: in its box, and once one opens them on a phone. */
const LINES = 6;
const LINES_ON_PHONE = 5;

/** As one picks it with a thumb. What it says is a line until one wants to change it, or it isn't what is saved. */
function OnPhone({
	given: { said, who, isNew, inCell, roles },
	its,
	words,
	foot,
	onNew,
}: {
	readonly given: Given;
	readonly its: Its;
	readonly words: (rows: number) => ReactNode;
	readonly foot: ReactNode;
	readonly onNew: () => void;
}) {
	const { saved, standing, pick, write } = its;
	const [writes, setWrites] = useState(false);
	const isNone = said.role === "" && said.brief.trim() === "";
	return (
		<>
			<RoleChips
				inCell={inCell}
				onNew={roles.may.length === 0 ? undefined : onNew}
				onNone={() => write("")}
				onPick={pick}
				own={saved === undefined ? said.role : ""}
				picked={saved}
				roles={roles}
			/>
			{writes || its.isOther ? (
				<div className={chips.written}>
					{words(LINES_ON_PHONE)}
					{foot}
				</div>
			) : (
				<RoleSays
					onOpen={() => setWrites(true)}
					words={isNone ? originOf(standing, { name: "", who, isNew, isBare: true }) : gist(said)}
				/>
			)}
		</>
	);
}

/** Whose words they are, and the ways from there to others. */
function Origin({
	said: { role, brief, operator },
	who,
	isNew,
	roles,
	its,
	onOpen,
}: Given & { readonly its: Its; readonly onOpen: (start: Start) => void }) {
	const { saved, standing, isOther, former, hasWritten, pick, type, bringBack } = its;
	return (
		<div className={styles.boxFoot} data-kurowire-role-origin="">
			<span aria-live="polite">
				{originOf(standing, {
					name: saved?.name ?? role,
					who: who || "this agent",
					isNew,
					isBare: brief.trim() === "",
				})}
			</span>
			{former === undefined ? null : (
				<button className={shared.textButton} onClick={() => type(former.brief)} type="button">
					Start from {former.name}
				</button>
			)}
			{hasWritten ? (
				<button className={shared.textButton} data-kurowire-written="" onClick={bringBack} type="button">
					Bring back what you wrote
				</button>
			) : null}
			{isOther && saved !== undefined ? (
				<button className={shared.textButton} data-kurowire-as-saved="" onClick={() => pick(saved)} type="button">
					{standing === "earlier" ? "Take the saved one" : "Back to the saved one"}
				</button>
			) : null}
			<Keep
				isChanged={isOther}
				onOpen={onOpen}
				roles={roles}
				saved={saved}
				written={{ name: role, brief, operator }}
			/>
		</div>
	);
}

/** Opens the role to be edited, or what is written here as a role to save: a new one, or in the place of what it says. */
function Keep({
	saved,
	written,
	isChanged,
	roles,
	onOpen,
}: {
	readonly saved: SeenRole | undefined;
	readonly written: Draft["written"];
	readonly isChanged: boolean;
	readonly roles: RolesHeld;
	readonly onOpen: (start: Start) => void;
}) {
	if (written.name === "" || roles.may.length === 0) {
		return null;
	}
	const words = { edit: "Edit role…", copy: "Edit a copy…", put: "Save to the role…", keep: "Save as a role…" };
	const ways = isChanged ? (["put", "keep"] as const) : (["edit", "copy"] as const);
	const canEdit = saved?.may === true;
	// What one wrote over a default is a role of one's own.
	const isNew = saved === undefined || (isChanged && saved.at === "kurowire");
	const way = isNew ? "keep" : ways[canEdit ? 0 : 1];
	const start = (): Start => {
		if (isNew || !canEdit) {
			return startNew(asNew(written, roles));
		}
		return isChanged ? { id: saved.id, draft: { written, to: saved.at, seen: saved.saved } } : { id: saved.id };
	};
	return (
		<button className={shared.textButton} data-kurowire-open-role={way} onClick={() => onOpen(start())} type="button">
			{words[way]}
		</button>
	);
}

/** Whose words they are that stand there. */
function originOf(
	standing: Standing,
	{
		name,
		who,
		isNew,
		isBare,
	}: {
		readonly name: string;
		readonly who: string;
		readonly isNew: boolean;
		/** Whether it is told nothing. */
		readonly isBare: boolean;
	},
): string {
	const words: Readonly<Record<Standing, string>> = {
		none: isBare ? "No role: it does what you ask of it." : "Your own text, for this agent alone.",
		own: `Only ${who} has this role.`,
		deleted: `The saved ${name} was deleted. ${who} keeps what it said.`,
		same: `This is the saved ${name}. What you change here is for ${who} only.`,
		earlier: `This is what ${name} said earlier. The saved one was changed since.`,
		changed: `Changed for ${who} only. The saved ${name} ${isNew ? "stays as it is" : "says something else"}.`,
	};
	return words[standing];
}
