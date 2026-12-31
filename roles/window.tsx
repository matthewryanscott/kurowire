// The roles there are, to look at, make, change, copy, move, delete and put back: in the settings, on a library's page, and
// in a window over any dialog in which one picks a role. On a phone they are a list, and one opens in its place.

import { Button, Search } from "@earendil-works/elanor-react";
import { type KeyboardEvent, type ReactNode, useId, useState } from "react";
import { Does } from "../action-icons.tsx";
import { Defaults } from "../dialogs/defaults.tsx";
import { Frame, Ways } from "../dialogs/frame.tsx";
import { useLeaving } from "../dialogs/leaving.tsx";
import shared from "../kurowire.module.css";
import { isOfWord } from "../parts/composing.ts";
import { usePhone } from "../phone/form.ts";
import type { Role } from "../shapes.ts";
import { SheetStep } from "../sheets/frame.tsx";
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
	const { all, gone, may, isReady } = roles;
	const [picked, setPicked] = useState(start?.id);
	const [query, setQuery] = useState("");
	/** Whether one came to it by the arrows: then the keys stay in the list, to go on. */
	const [isStepped, setStepped] = useState(false);
	const list = useId();
	const there = [...all, ...gone];
	const isThere = (its: string) => drafts.of[its] !== undefined || there.some(({ id }) => id === its);
	// One comes back to what one wrote. One that isn't there any more stays open while something is written in it.
	const [first] = [...Object.keys(drafts.of), ...all.map(({ id }) => id)];
	const isPhone = usePhone();
	const open = picked !== undefined && isThere(picked) ? picked : (first ?? "");
	const role = there.find(({ id }) => id === open);
	const begun = Object.entries(drafts.of).filter(([id]) => isNew(id));
	const { hasOwn, defaults, found, ...fold } = useFold(all, query, start);
	const shown = [...found, ...search(gone, query).found];
	const go = (id: string | undefined, byKeys = false) => {
		setPicked(id);
		setStepped(byKeys);
	};
	const make = () => {
		const empty = begun.find(([, { written }]) => written.name === "" && written.brief === "");
		go(empty?.[0] ?? drafts.begin(asNew({}, roles)));
	};
	const copy = ({ name, brief, operator }: Written, from: SeenRole) => {
		const to = from.at === "global" && may.includes("global") ? "global" : (may[0] ?? "project");
		const taken = all.filter(({ at }) => at === to).map((each) => each.name);
		go(drafts.begin(asNew({ name: freeRoleName(taken, name), brief, operator }, roles, to)));
	};
	const onKeyDown = (event: KeyboardEvent) => {
		const step = STEPS[event.key];
		if (step !== undefined && !isOfWord(event)) {
			event.preventDefault();
			const ids = [...begun.map(([id]) => id), ...shown.map(({ id }) => id)];
			go(stepped(ids, open, step), true);
		}
	};
	const listed = (
		<div className={styles.side}>
			<Seek
				count={all.length}
				onKeyDown={onKeyDown}
				onMake={may.length === 0 ? undefined : make}
				onQuery={setQuery}
				query={query}
			/>
			<RoleList
				above={isReady && !hasOwn && begun.length === 0 && query === "" ? <NoOwn may={may.length > 0} /> : null}
				active={isPhone ? undefined : open}
				begun={begun.map(([id, { written }]) => ({ id, name: written.name.trim() }))}
				defaults={(rows) =>
					query !== "" && rows.length === 0 ? null : (
						<Defaults
							{...fold}
							all={roles.defaults}
							away={roles.away}
							count={defaults}
							stays="Agents that have one keep it, with the text it has for them."
							what="roles"
						>
							{rows}
						</Defaults>
					)
				}
				id={list}
				onKeyDown={onKeyDown}
				onPick={(id) => go(id)}
				roles={roles}
				shown={shown}
				unsaved={new Set(Object.keys(drafts.of))}
			>
				{query !== "" && shown.length + begun.length === 0 ? (
					<p className={styles.none}>No role has that in it</p>
				) : null}
			</RoleList>
			{may.length === 0 ? null : <MakeAtFoot onMake={make} />}
		</div>
	);
	const opened = (
		<Opened
			{...{ role, roles, having, drafts, open, onUse, onClose }}
			isToWrite={!isStepped && (isNew(open) || (open === start?.id && onUse !== undefined))}
			onCopy={copy}
			onPick={(id) => go(id)}
		/>
	);
	return (
		<Laid
			isOpen={open === picked}
			list={listed}
			onBack={() => go(undefined)}
			opened={opened}
			title={role?.name ?? "New role"}
		/>
	);
}

/** What one looks for among them, and the way to a new one. On a phone that is at the foot. */
function Seek({
	count,
	query,
	onQuery,
	onKeyDown,
	onMake,
}: {
	readonly count: number;
	readonly query: string;
	readonly onQuery: (query: string) => void;
	readonly onKeyDown: (event: KeyboardEvent) => void;
	/** Left out: this person may make none. */
	readonly onMake: (() => void) | undefined;
}) {
	const isPhone = usePhone();
	return (
		<div className={styles.sideHead}>
			<Search
				aria-label="Search roles"
				density={isPhone ? "default" : "compact"}
				onKeyDown={onKeyDown}
				onValueChange={onQuery}
				placeholder={`Search ${count} roles`}
				value={query}
			/>
			{onMake === undefined || isPhone ? null : (
				<Button data-kurowire-make-role="" iconStart={<Does.Make />} hierarchy="secondary" onClick={onMake}>
					New role
				</Button>
			)}
		</div>
	);
}
const MakeAtFoot = ({ onMake }: { readonly onMake: () => void }) =>
	usePhone() ? (
		<Ways>
			<Button data-kurowire-make-role="" hierarchy="secondary" iconStart={<Does.Make />} onClick={onMake}>
				New role
			</Button>
		</Ways>
	) : null;

/** The list beside the one that is open; on a phone the one or the other. */
function Laid({
	list,
	opened,
	isOpen,
	title,
	onBack,
}: {
	readonly list: ReactNode;
	readonly opened: ReactNode;
	/** Whether somebody opened it: one stands open beside the list anyway. */
	readonly isOpen: boolean;
	readonly title: string;
	readonly onBack: () => void;
}) {
	const isPhone = usePhone();
	if (isPhone && isOpen) {
		return (
			<>
				<SheetStep onBack={onBack} title={title} />
				{opened}
			</>
		);
	}
	return isPhone ? (
		list
	) : (
		<>
			<p className={shared.muted}>
				A role says what an agent does and how it goes about it. The agent has it before it at every step, however
				long it runs. It gets a copy as it is spawned: what you change here is for those to come.
			</p>
			<div className={styles.window} data-kurowire-roles-window="">
				{list}
				{opened}
			</div>
		</>
	);
}

/** The role that is open: to write in, or to read where one can't. */
function Opened({
	open,
	role,
	roles,
	having,
	drafts,
	isToWrite,
	onPick,
	onCopy,
	onUse,
	onClose,
}: Pick<Given, "roles" | "onUse"> & {
	/** Its id; `""`: there is none. */
	readonly open: string;
	readonly role: SeenRole | undefined;
	readonly having: Having;
	readonly drafts: Drafts;
	readonly isToWrite: boolean;
	readonly onPick: (id: string) => void;
	readonly onCopy: (written: Written, from: SeenRole) => void;
	readonly onClose: (() => void) | undefined;
}) {
	const draft = drafts.of[open];
	if (open === "") {
		return <Nothing onClose={onClose} />;
	}
	if (role !== undefined && draft === undefined && (role.gone || !role.may)) {
		return <Reading key={open} onClose={onClose} onCopy={onCopy} onPick={onPick} role={role} roles={roles} />;
	}
	return (
		<RoleForm
			draft={draft}
			having={having}
			isToWrite={isToWrite}
			key={open}
			onChange={(next) => drafts.write(open, next)}
			onClose={onClose}
			onCopy={onCopy}
			onSettled={(next) => {
				drafts.drop(open);
				onPick(next);
			}}
			onUse={onUse}
			role={role}
			roles={roles}
		/>
	);
}

/** The defaults in their section, closed from the start once there is a role of one's own. What one looks for opens it. */
function useFold(all: readonly SeenRole[], query: string, start: Start | undefined) {
	const [unfolded, setUnfolded] = useState<boolean>();
	const defaults = all.filter(({ at }) => at === "kurowire");
	const hasOwn = defaults.length < all.length;
	const isOpen = query !== "" || (unfolded ?? (!hasOwn || defaults.some(({ id }) => id === start?.id)));
	return {
		hasOwn,
		defaults: defaults.length,
		found: search(all, query).found.filter(({ at }) => isOpen || at !== "kurowire"),
		isOpen,
		onToggle: () => setUnfolded(!isOpen),
	};
}

/** Stands where one's own roles come, below the way to make one. */
const NoOwn = ({ may }: { readonly may: boolean }) =>
	may ? (
		<p className={styles.none} data-kurowire-no-own="roles">
			No role of your own yet. Say in your own words what an agent should do, and give it to as many as you like.
		</p>
	) : (
		<p className={styles.none}>Nobody made a role here yet.</p>
	);

/** Beside a list with nothing in it. */
const Nothing = ({ onClose }: { readonly onClose: (() => void) | undefined }) => (
	<section className={styles.detail}>
		<div className={styles.detailFoot}>
			<span className={styles.apart} />
			{onClose === undefined ? null : (
				<Button data-kurowire-role-close="" hierarchy="primary" onClick={onClose}>
					Done
				</Button>
			)}
		</div>
	</section>
);
