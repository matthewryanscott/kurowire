// The role of an agent, as one thing: which it is and what it says, to pick, to write, and to change for this agent alone.

import { TextArea } from "@earendil-works/elanor-react";
import { useState } from "react";
import shared from "../kurowire.module.css";
import { BRIEF_MAX, type Role } from "../shapes.ts";
import { asNew, type Draft, NEW, type Start } from "./drafts.ts";
import { RoleField } from "./field.tsx";
import type { RolesHeld } from "./held.ts";
import { named } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import styles from "./roles.module.css";
import { type Having, RolesWindow } from "./window.tsx";

/** What an agent has of a role: its name, and what it says to that agent. */
type Said = Pick<Role, "brief" | "operator"> & { readonly role: string };
/** A text that was here before, to be had again. */
interface Before {
	readonly text: string;
	readonly words: string;
}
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

/** The saved role an agent has, whether it has another text, and what is lost of its text by another role. */
function useRole({ said: { role, brief }, roles, onPick, onChange }: Given) {
	const [before, setBefore] = useState<Before>();
	const saved = named(role, roles.offered);
	const isChanged = saved !== undefined && saved.brief !== brief;
	const isWritten = brief.trim() !== "" && (saved === undefined || isChanged);
	return {
		saved,
		isChanged,
		before,
		pick: (next: Role) => {
			const isLost = isWritten && next.brief !== brief;
			setBefore(isLost ? { text: brief, words: "Bring back what you wrote" } : undefined);
			onPick(next);
		},
		/** A role of its own has a text of its own: that of the one it had is there to start from. */
		write: (name: string) => {
			if (saved === undefined || isChanged) {
				onChange({ role: name });
				return;
			}
			setBefore(brief === "" ? undefined : { text: brief, words: `Start from ${saved.name}` });
			onChange({ role: name, brief: "", operator: false });
		},
		type: (text: string) => {
			setBefore(undefined);
			onChange({ brief: text });
		},
	};
}

export function RolePart(given: Given) {
	const { said, who, isNew, inCell, roles, having, onPick } = given;
	const { role, brief, operator } = said;
	const { saved, isChanged, before, pick, write, type } = useRole(given);
	const [opened, setOpened] = useState<Opened>();
	const open = (name?: string) =>
		setOpened(
			name === undefined
				? { id: saved?.id, isForAgent: false }
				: { id: NEW, draft: asNew({ name }, roles), isForAgent: true },
		);
	return (
		<section className={styles.part}>
			<b>Role</b>
			<div className={styles.box} data-changed={isChanged ? "" : undefined}>
				<RoleField
					inCell={inCell}
					isChanged={isChanged}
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
					placeholder={
						saved?.operator === true
							? "It says nothing: such an agent can spawn others and arrange the grid, and does what you ask of it."
							: "What it does, and how it goes about it. It can stay empty."
					}
					rows={6}
					value={brief}
				/>
				<div className={styles.boxFoot} data-kurowire-role-origin="">
					<span aria-live="polite">
						<Origin isChanged={isChanged} isNew={isNew} role={role} saved={saved} who={who || "this agent"} />
					</span>
					{before === undefined ? null : (
						<button className={shared.textButton} onClick={() => type(before.text)} type="button">
							{before.words}
						</button>
					)}
					{isChanged && saved !== undefined ? (
						<button
							className={shared.textButton}
							data-kurowire-as-saved=""
							onClick={() => pick(saved)}
							type="button"
						>
							Back to the saved one
						</button>
					) : null}
					<Keep
						isChanged={isChanged}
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
	const way = saved === undefined ? "keep" : ways[canEdit ? 0 : 1];
	const start = (): Start => {
		if (!canEdit) {
			return { id: NEW, draft: asNew(written, roles) };
		}
		const to = saved.at === "kurowire" ? "project" : saved.at;
		return isChanged ? { id: saved.id, draft: { written, to, seen: saved.saved } } : { id: saved.id };
	};
	return (
		<button className={shared.textButton} data-kurowire-open-role={way} onClick={() => onOpen(start())} type="button">
			{words[way]}
		</button>
	);
}

/** Whose words they are that stand there. */
function Origin({
	saved,
	role,
	who,
	isChanged,
	isNew,
}: {
	readonly saved: SeenRole | undefined;
	readonly role: string;
	readonly who: string;
	readonly isChanged: boolean;
	readonly isNew: boolean;
}) {
	if (role === "") {
		return null;
	}
	if (saved === undefined) {
		return `Only ${who} has this role.`;
	}
	if (isChanged) {
		return `Changed for ${who} only. The saved ${saved.name} ${isNew ? "stays as it is" : "says something else"}.`;
	}
	return `This is the saved ${saved.name}. What you change here is for ${who} only.`;
}
