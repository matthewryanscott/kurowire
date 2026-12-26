// The roles there are, to look at, make, change, copy, move, delete and put back: on a library's page, and in a window over
// the grid and over any dialog in which one picks a role.

import { Button, Search } from "@earendil-works/elanor-react";
import { type KeyboardEvent, useId, useState } from "react";
import { Ask } from "../dialogs/ask.tsx";
import { Frame } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import type { Role } from "../shapes.ts";
import { listed } from "../words.ts";
import { asNew, type Draft, type Drafts, NEW, type Start, useDrafts } from "./drafts.ts";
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

/** In a window over the grid, or over the dialog of the agent a role is for. */
export function RolesWindow({ onClose, onUse, ...given }: Given & { readonly onClose: () => void }) {
	const drafts = useDrafts(given.roles, given.start);
	const [leaving, setLeaving] = useState(false);
	const use = (role: Role) => {
		onUse?.(role);
		onClose();
	};
	return (
		<Frame
			name="roles"
			onClose={() => (drafts.unsaved.length > 0 ? setLeaving(true) : onClose())}
			title="Roles"
			wide={true}
		>
			<Body {...given} drafts={drafts} onClose={onClose} onUse={onUse === undefined ? undefined : use} />
			{leaving ? (
				<Ask
					name="leave-roles"
					onClose={() => setLeaving(false)}
					onYes={onClose}
					title="Leave without saving?"
					yes="Leave without saving"
				>
					<p>What you wrote in {listed(drafts.unsaved.map((name) => name || "the new role"))} isn't saved.</p>
				</Ask>
			) : null}
		</Frame>
	);
}

/** On a page of its own, which nothing closes. */
export const RolesPage = ({ roles }: Pick<Given, "roles">) => (
	<Body drafts={useDrafts(roles)} onClose={undefined} roles={roles} />
);

function Body({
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
	// One that isn't there any more stays open while something is written in it.
	const isThere =
		picked !== undefined && (there.some((each) => each.id === picked) || drafts.of[picked] !== undefined);
	const open = isThere ? picked : (all[0]?.id ?? NEW);
	const role = there.find(({ id }) => id === open);
	const draft = drafts.of[open];
	const shown = [...search(all, query).found, ...search(gone, query).found];
	const make = (next: Draft) => {
		drafts.write(NEW, next);
		setPicked(NEW);
	};
	const copy = ({ name, brief, operator }: Written, from: SeenRole) => {
		const to = from.at === "global" && may.includes("global") ? "global" : (may[0] ?? "project");
		const taken = all.filter(({ at }) => at === to).map((each) => each.name);
		make(asNew({ name: freeRoleName(taken, name), brief, operator }, roles, to));
	};
	const onKeyDown = (event: KeyboardEvent) => {
		const step = STEPS[event.key];
		if (step !== undefined) {
			event.preventDefault();
			const ids = shown.map(({ id }) => id);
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
							<Button
								data-kurowire-make-role=""
								hierarchy="secondary"
								onClick={() => make(drafts.of[NEW] ?? asNew({}, roles))}
							>
								New role
							</Button>
						)}
					</div>
					<RoleList
						active={open}
						id={list}
						onKeyDown={onKeyDown}
						onPick={({ id }) => setPicked(id)}
						roles={roles}
						shown={shown}
						unsaved={new Set(Object.keys(drafts.of))}
					>
						{shown.length === 0 ? <p className={styles.none}>No role has that in it</p> : null}
					</RoleList>
				</div>
				{isFixed ? (
					<Reading key={open} onClose={onClose} onCopy={copy} onPick={setPicked} role={role} roles={roles} />
				) : (
					<RoleForm
						draft={draft}
						having={having}
						isToWrite={open === NEW || (open === start?.id && onUse !== undefined)}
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
