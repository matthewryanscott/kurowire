// The role of an agent, as one thing: which it is and what it says, to pick, to write, and to change for this agent alone.

import { TextArea } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { folded } from "../board/names.ts";
import shared from "../kurowire.module.css";
import { BRIEF_MAX, type Role } from "../shapes.ts";
import { asNew, type Draft, type Start, startNew } from "./drafts.ts";
import { RoleField } from "./field.tsx";
import type { RolesHeld } from "./held.ts";
import { markOf, named } from "./here.ts";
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
	const { said, who, isNew, inCell, roles, having, onPick } = given;
	const { role, brief, operator } = said;
	const { saved, standing, former, hasWritten, pick, write, type, bringBack } = useRole(given);
	const [opened, setOpened] = useState<Opened>();
	const open = (name?: string) =>
		setOpened(
			name === undefined
				? { id: saved?.id, isForAgent: false }
				: { ...startNew(asNew({ name }, roles)), isForAgent: true },
		);
	const isOther = saved !== undefined && standing !== "same";
	return (
		<section className={styles.part}>
			<b>Role</b>
			<div className={styles.box} data-changed={isOther ? "" : undefined}>
				<RoleField
					inCell={inCell}
					note={NOTES[standing]}
					onOpen={open}
					onPick={pick}
					onWrite={write}
					roles={roles}
					value={role}
				/>
				<TextArea
					aria-label={`What ${role || "the role"} says`}
					data-kurowire-field="role-says"
					maxLength={BRIEF_MAX}
					onValueChange={type}
					placeholder="What it does, and how it goes about it. It can stay empty."
					rows={6}
					value={brief}
				/>
				<div className={styles.boxFoot} data-kurowire-role-origin="">
					<span aria-live="polite">
						{originOf(standing, { name: saved?.name ?? role, who: who || "this agent", isNew })}
					</span>
					{former === undefined ? null : (
						<button className={shared.textButton} onClick={() => type(former.brief)} type="button">
							<Does.Copy /> Start from {former.name}
						</button>
					)}
					{hasWritten ? (
						<button className={shared.textButton} data-kurowire-written="" onClick={bringBack} type="button">
							<Does.Undo /> Bring back what you wrote
						</button>
					) : null}
					{isOther ? (
						<button
							className={shared.textButton}
							data-kurowire-as-saved=""
							onClick={() => pick(saved)}
							type="button"
						>
							<Does.SetBack /> {standing === "earlier" ? "Take the saved one" : "Back to the saved one"}
						</button>
					) : null}
					<Keep
						isChanged={isOther}
						onOpen={(start) => setOpened({ ...start, isForAgent: true })}
						roles={roles}
						saved={saved}
						written={{ name: role, brief, operator }}
					/>
				</div>
			</div>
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
			{way === "edit" ? <Does.Edit /> : null}
			{way === "copy" ? <Does.Copy /> : null}
			{way === "put" || way === "keep" ? <Does.Save /> : null}
			{words[way]}
		</button>
	);
}

/** Whose words they are that stand there. */
function originOf(
	standing: Standing,
	{ name, who, isNew }: { readonly name: string; readonly who: string; readonly isNew: boolean },
): string {
	const words: Readonly<Record<Standing, string>> = {
		none: "No role: it does what you ask of it.",
		own: `Only ${who} has this role.`,
		deleted: `The saved ${name} was deleted. ${who} keeps what it said.`,
		same: `This is the saved ${name}. What you change here is for ${who} only.`,
		earlier: `This is what ${name} said earlier. The saved one was changed since.`,
		changed: `Changed for ${who} only. The saved ${name} ${isNew ? "stays as it is" : "says something else"}.`,
	};
	return words[standing];
}
