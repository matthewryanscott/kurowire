// Roles in a list, by where they are kept: to give an agent one, or to look at one.

import { CheckIcon, FolderIcon, LayersIcon, PublicIcon } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEventHandler, type ReactNode, useEffect, useRef } from "react";
import { changeOf } from "../defaults.ts";
import type { RolePlace } from "../shapes.ts";
import { OPERATOR } from "../words.ts";
import type { RolesHeld } from "./held.ts";
import { gist, named } from "./here.ts";
import type { SeenRole } from "./kept.ts";
import styles from "./roles.module.css";

const TAGS: Readonly<Record<RolePlace, readonly [words: string, Icon: typeof FolderIcon]>> = {
	project: ["Project", FolderIcon],
	outer: ["Project", FolderIcon],
	global: ["Global", PublicIcon],
	kurowire: ["Default", LayersIcon],
};

/** Where a role is kept, beside its name. */
export function PlaceTag({ at }: { readonly at: RolePlace }) {
	const [words, Icon] = TAGS[at];
	return (
		<span className={styles.tag} data-kurowire-role-at={at}>
			<Icon />
			{words}
		</span>
	);
}

/** What stands over the roles of one place. */
function headingOf({ at, above, gone }: SeenRole, { project, placeAbove }: RolesHeld): string {
	if (gone) {
		return "Deleted lately";
	}
	const headings: Readonly<Record<RolePlace, string>> = {
		project: `Project: only in ${project}`,
		outer: `Project: in all of ${placeAbove(above)}`,
		global: "Global: in every project",
		kurowire: "Defaults",
	};
	return headings[at];
}

/** What is said below a role's name: what it is for, or why it isn't the one that is used. */
function wordsOf(role: SeenRole, { all, project }: RolesHeld): string {
	const nearer = role.gone ? undefined : named(role.name, all);
	if (nearer === undefined || nearer.id === role.id) {
		return gist(role);
	}
	if (nearer.at === role.at && nearer.above === role.above) {
		return "Not used: another one here has this name";
	}
	return nearer.at === "global" ? "Not used: there is a global one" : `Not used here: ${project} has its own`;
}

/** What a key does in a list of roles that `keys` moves in: up and down by one. */
export const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };
/** The one of `ids` that is `step` after `from`; it stays at the ends. */
export const stepped = (ids: readonly string[], from: string | undefined, step: number): string | undefined =>
	ids[Math.max(0, Math.min(ids.indexOf(from ?? "") + step, ids.length - 1))];

/** The id of a role's row, which the field that has the keys names as the one they are on. */
export const rowId = (list: string, role: string) => `${list}-${role}`;

const NOTHING: readonly never[] = [];

export function RoleList({
	id,
	roles,
	shown,
	active,
	picked,
	begun = NOTHING,
	unsaved,
	follow = true,
	onPick,
	above,
	defaults,
	children,
	onKeyDown,
}: {
	readonly id: string;
	readonly roles: RolesHeld;
	/** Those of them that are listed. */
	readonly shown: readonly SeenRole[];
	/** Which one the keys are on. */
	readonly active: string | undefined;
	/** Which one an agent has. */
	readonly picked?: string | undefined;
	/** New ones that aren't saved yet, `""` for one without a name so far. */
	readonly begun?: readonly { readonly id: string; readonly name: string }[];
	/** Those with something written in them that isn't saved. */
	readonly unsaved?: ReadonlySet<string>;
	/** Whether the one the keys are on is brought into view: else the list opens at its top. */
	readonly follow?: boolean;
	readonly onPick: (id: string) => void;
	/** What stands before all of them. */
	readonly above?: ReactNode;
	/** Puts the rows of the defaults in a section that folds; left out: they stand under a heading as the others. */
	readonly defaults?: (rows: readonly ReactNode[]) => ReactNode;
	readonly children?: ReactNode;
	/** For a list that has the keys itself; else they are in a field, which says what they are on. */
	readonly onKeyDown?: KeyboardEventHandler<HTMLElement>;
}) {
	const list = useRef<HTMLDivElement>(null);
	// biome-ignore lint/correctness/useExhaustiveDependencies: it looks for the row `active` is on, once that is drawn.
	useEffect(() => {
		if (follow) {
			list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
		}
	}, [active, follow]);
	const isDefault = ({ at, gone }: SeenRole) => at === "kurowire" && !gone;
	const rowsOf = (those: readonly SeenRole[]) =>
		those.map((role) => (
			<Row
				id={rowId(id, role.id)}
				isActive={role.id === active}
				isPicked={role.id === picked}
				isUnsaved={unsaved?.has(role.id) === true}
				key={role.id}
				onPick={() => onPick(role.id)}
				role={role}
				words={wordsOf(role, roles)}
			/>
		));
	const groupsOf = (those: readonly SeenRole[]) =>
		[...Map.groupBy(those, (role) => headingOf(role, roles))].map(([heading, them]) => (
			<fieldset aria-label={heading} className={styles.group} key={heading}>
				<h3>{heading}</h3>
				{rowsOf(them)}
			</fieldset>
		));
	const ours = shown.filter(isDefault);
	return (
		<div
			aria-activedescendant={onKeyDown === undefined || active === undefined ? undefined : rowId(id, active)}
			aria-label="Roles"
			className={styles.list}
			id={id}
			ref={list}
			role="listbox"
			onKeyDown={onKeyDown}
			tabIndex={onKeyDown === undefined ? -1 : 0}
		>
			{above}
			{begun.length === 0 ? null : (
				<fieldset aria-label="New" className={styles.group}>
					<h3>New</h3>
					{begun.map(({ id: its, name }) => (
						<Option
							id={rowId(id, its)}
							isActive={its === active}
							key={its}
							name={name}
							onPick={() => onPick(its)}
						>
							<span>
								<b className={styles.name}>{name || "New role"}</b>
								<span className={styles.unsaved}>Not saved</span>
							</span>
						</Option>
					))}
				</fieldset>
			)}
			{groupsOf(shown.filter((role) => !(role.gone || isDefault(role))))}
			{defaults === undefined ? groupsOf(ours) : defaults(rowsOf(ours))}
			{groupsOf(shown.filter(({ gone }) => gone))}
			{children}
		</div>
	);
}

/** A row takes a press, and never the focus: the keys stay in the field, or on the list. */
export function Option({
	id,
	isActive,
	onPick,
	children,
	name,
}: {
	readonly id: string;
	readonly isActive: boolean;
	readonly onPick: () => void;
	readonly children: ReactNode;
	readonly name?: string;
}) {
	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: the field or the list has the keys, and says which row they are on.
		// biome-ignore lint/a11y/useFocusableInteractive: as above.
		<div
			aria-selected={isActive}
			className={styles.row}
			data-kurowire-role={name}
			id={id}
			onClick={onPick}
			onMouseDown={(event) => event.preventDefault()}
			role="option"
		>
			{children}
		</div>
	);
}

function Row({
	role,
	words,
	isPicked,
	isUnsaved,
	...option
}: {
	readonly id: string;
	readonly role: SeenRole;
	readonly words: string;
	readonly isActive: boolean;
	readonly isPicked: boolean;
	readonly isUnsaved: boolean;
	readonly onPick: () => void;
}) {
	return (
		<Option {...option} name={role.name}>
			<span>
				<b className={styles.name} title={role.name}>
					{role.name}
				</b>
				{role.operator && !OPERATOR.test(role.name) ? <span className={styles.operator}>Operator</span> : null}
				{role.at === "kurowire" && changeOf("role", role) !== undefined ? (
					<span className={styles.changed}>Changed</span>
				) : null}
				{role.first ? (
					<span className={styles.tag} data-kurowire-role-first="">
						New agents
					</span>
				) : null}
				{isUnsaved ? <span className={styles.unsaved}>Not saved</span> : null}
				{isPicked ? <CheckIcon aria-label="It has this one" /> : null}
			</span>
			<small>{words}</small>
		</Option>
	);
}
