// The roles there are, to look at, make, change, copy, move, delete and put back: in the settings, on a library's page, and
// in a window over any dialog in which one picks a role.

import { Button, Search } from "@earendil-works/elanor-react";
import { type KeyboardEvent, useId, useState } from "react";
import { Frame } from "../dialogs/frame.tsx";
import { useLeaving } from "../dialogs/leaving.tsx";
import shared from "../kurowire.module.css";
import type { Role } from "../shapes.ts";
import { asNew, type Drafts, isNew, type Start, useDrafts } from "./drafts.ts";
import { RoleForm } from "./form.tsx";
import type { RolesHeld } from "./held.ts";
import { freeRoleName, search } from "./here.ts";
import type { SeenRole, Written } from "./kept.ts";
import { RoleList, STEPS, stepped } from "./list.tsx";
import { Reading } from "./reading.tsx";
import styles from "./roles.module.css";

/** Who on the grid has a role, by its name. */
export type Having = (role: string) => readonly string[];
const NOBODY: Having = () => [];

interface Given {
	readonly roles: RolesHeld;
	readonly start?: Start | undefined;
	readonly having?: Having | undefined;
	/** Gives a role to the agent it is opened for. */
	readonly onUse?: ((role: Role) => void) | undefined;
}

/** In a window over the dialog of the agent or the cell a role is for. */
export function RolesWindow({ onClose, onUse, ...given }: Given & { readonly onClose: () => void }) {
	const drafts = useDrafts(given.roles, given.start);
	const { leave, question } = useLeaving({
		unsaved: () => drafts.unsaved().map((name) => name || "a new role"),
		drop: drafts.dropAll,
		onClose,
	});
	const use = (role: Role) => {
		onUse?.(role);
		leave();
	};
	return (
		<Frame name="roles" onClose={() => leave()} title="Roles" wide={true}>
			<RolesPanel {...given} drafts={drafts} onClose={() => leave()} onUse={onUse === undefined ? undefined : use} />
			{question}
		</Frame>
	);
}

/** On a page of its own. Nothing asks before one leaves that: what is written is there when one comes back. */
export const RolesPage = ({ roles }: Pick<Given, "roles">) => (
	<RolesPanel drafts={useDrafts(roles)} onClose={undefined} roles={roles} />
);

/** They themselves, in whatever they stand. */
export function RolesPanel({
	roles,
	start,
	having = NOBODY,
	drafts,
	onUse,
	onClose,
}: Given & { readonly drafts: Drafts; readonly onClose: (() => void) | undefined }) {
	const { all, gone, may } = roles;
	const [picked, setPicked] = useState(start?.id);
	const [query, setQuery] = useState("");
	const list = useId();
	const there = [...all, ...gone];
	const isThere = (its: string) => drafts.of[its] !== undefined || there.some(({ id }) => id === its);
	// One comes back to what one wrote. One that isn't there any more stays open while something is written in it.
	const [first] = [...Object.keys(drafts.of), ...all.map(({ id }) => id)];
	const open = picked !== undefined && isThere(picked) ? picked : (first ?? "");
	const role = there.find(({ id }) => id === open);
	const draft = drafts.of[open];
	const begun = Object.entries(drafts.of).filter(([id]) => isNew(id));
	const shown = [...search(all, query).found, ...search(gone, query).found];
	const make = () => {
		const empty = begun.find(([, { written }]) => written.name === "" && written.brief === "");
		setPicked(empty?.[0] ?? drafts.begin(asNew({}, roles)));
	};
	const copy = ({ name, brief, operator }: Written, from: SeenRole) => {
		const to = from.at === "global" && may.includes("global") ? "global" : (may[0] ?? "project");
		const taken = all.filter(({ at }) => at === to).map((each) => each.name);
		setPicked(drafts.begin(asNew({ name: freeRoleName(taken, name), brief, operator }, roles, to)));
	};
	const onKeyDown = (event: KeyboardEvent) => {
		const step = STEPS[event.key];
		if (step !== undefined) {
			event.preventDefault();
			const ids = [...begun.map(([id]) => id), ...shown.map(({ id }) => id)];
			setPicked(stepped(ids, open, step));
		}
	};
	const isFixed = role !== undefined && draft === undefined && (role.gone || !role.may);
	return (
		<>
			<p className={shared.muted}>
				A role says what an agent does and how it goes about it. The agent has it before it at every step, however
				long it runs, while what is only said in a conversation is cut short in time. It gets a copy as it is
				spawned: what you change here is for those to come.
			</p>
			<div className={styles.window} data-kurowire-roles-window="">
				<div className={styles.side}>
					<div className={styles.sideHead}>
						<Search
							aria-label="Search roles"
							density="compact"
							onKeyDown={onKeyDown}
							onValueChange={setQuery}
							placeholder={`Search ${all.length} roles`}
							value={query}
						/>
						{may.length === 0 ? null : (
							<Button data-kurowire-make-role="" hierarchy="secondary" onClick={make}>
								New role
							</Button>
						)}
					</div>
					<RoleList
						active={open}
						begun={begun.map(([id, { written }]) => ({ id, name: written.name.trim() }))}
						id={list}
						onKeyDown={onKeyDown}
						onPick={setPicked}
						roles={roles}
						shown={shown}
						unsaved={new Set(Object.keys(drafts.of))}
					>
						{shown.length + begun.length === 0 ? <p className={styles.none}>No role has that in it</p> : null}
					</RoleList>
				</div>
				{isFixed ? (
					<Reading key={open} onClose={onClose} onCopy={copy} onPick={setPicked} role={role} roles={roles} />
				) : (
					<RoleForm
						draft={draft}
						having={having}
						isToWrite={isNew(open) || (open === start?.id && onUse !== undefined)}
						key={open}
						onChange={(next) => drafts.write(open, next)}
						onClose={onClose}
						onCopy={copy}
						onSettled={(next) => {
							drafts.drop(open);
							setPicked(next);
						}}
						onUse={onUse}
						role={role}
						roles={roles}
					/>
				)}
			</div>
		</>
	);
}
