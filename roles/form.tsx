// A role to write: a new one, or one there is. Its name and what it says are one thing, as an agent has them.

import { Button, Input, TextArea } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useId, useState } from "react";
import { Does } from "../action-icons.tsx";
import { folded } from "../board/names.ts";
import { Choice, Refusal, sendOnEnter, Toggle, useCaretFirst, Ways } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { Sign } from "../parts/sign.tsx";
import { BRIEF_MAX, NAME_MAX, type Role } from "../shapes.ts";
import { useFoot } from "../sheets/frame.tsx";
import { Row, Rows } from "../sheets/row.tsx";
import { listed, worded } from "../words.ts";
import { AskDelete, AskNarrow } from "./ask.tsx";
import { asNew, asSaved, type Draft } from "./drafts.ts";
import type { RolesHeld } from "./held.ts";
import { markedIn, named } from "./here.ts";
import { History } from "./history.tsx";
import type { Saving, SeenRole, Written } from "./kept.ts";
import styles from "./roles.module.css";
import type { Having } from "./window.tsx";

interface Given {
	/** What is saved; `undefined`: a new one, or one that isn't there any more. */
	readonly role: SeenRole | undefined;
	/** What is written and not saved; `undefined`: nothing. */
	readonly draft: Draft | undefined;
	readonly roles: RolesHeld;
	readonly having: Having;
	readonly onChange: (draft: Draft) => void;
	/** Nothing of it is unsaved any more; `id`: the one to look at now. */
	readonly onSettled: (id: string) => void;
	readonly onCopy: (written: Written, from: SeenRole) => void;
	readonly onUse: ((role: Role) => void) | undefined;
	readonly onClose: (() => void) | undefined;
	/** Whether one came to write in it: the keys are there then. */
	readonly isToWrite: boolean;
}

/** What stands in the way of saving; `undefined`: nothing. */
function problemOf(role: SeenRole | undefined, { written, to }: Draft, { all, may, project }: RolesHeld) {
	const mayStay = role?.may === true && role.at === to;
	if (!(mayStay || may.some((place) => place === to))) {
		return "You may not change this one any more. A copy keeps what you wrote";
	}
	const twin = all.find(({ at, id, name }) => at === to && id !== role?.id && folded(name) === folded(written.name));
	const keepsName = role?.at === to && folded(role.name) === folded(written.name);
	return twin === undefined || keepsName
		? undefined
		: `${to === "kurowire" ? "The defaults have" : `${to === "global" ? "Global" : project} has`} a role named ${twin.name} already`;
}

/** Saves what is written, and deletes; `use`: what then gets the role. */
function useSaving({ role, roles, onSettled, onUse }: Given, draft: Draft) {
	const { pending, error, run } = useAction();
	const save = async () => {
		const { written, to } = draft;
		// Kept somewhere else, it is marked there as it was.
		const first = draft.first ?? (to === role?.at ? undefined : role?.first);
		const whole = { ...written, name: written.name.trim() };
		// The text on the page says who saved it meanwhile: this is meant to stand in its place.
		const which: Partial<Saving> = role === undefined ? {} : { id: role.id, seen: role.saved };
		const done = await run(() =>
			roles.save({ ...which, role: whole, to, ...(first === undefined ? {} : { first }) }),
		);
		if (done.kind === "done") {
			onSettled(done.value);
			onUse?.({ id: done.value, ...whole });
		}
	};
	const remove = async (one: SeenRole) => {
		const { kind } = await run(() => roles.remove(one));
		if (kind === "done") {
			onSettled(roles.all.find(({ id }) => id !== one.id)?.id ?? "");
		}
	};
	return { pending, error: error === undefined ? undefined : worded(error), save, remove };
}

/** What is asked before something is done, and what does it. */
interface Asking {
	readonly Ask: typeof AskDelete;
	readonly yes: () => Promise<void>;
}

export function RoleForm(given: Given) {
	const { role, roles, having, onChange, onSettled, onUse, isToWrite: isAsked } = given;
	const isToWrite = useCaretFirst() && isAsked;
	const form = useId();
	const draft = given.draft ?? (role === undefined ? asNew({}, roles) : asSaved(role));
	const { written, to } = draft;
	const isChanged = given.draft !== undefined;
	const { pending, error, save, remove } = useSaving(given, draft);
	const [asking, setAsking] = useState<Asking>();
	const name = written.name.trim();
	const problem = isChanged ? problemOf(role, draft, roles) : undefined;
	const canUse = !isChanged && role !== undefined && onUse !== undefined;
	const canSave = isChanged && name !== "" && problem === undefined;
	const change = (some: Partial<Written>) =>
		onChange({ ...draft, isBack: undefined, written: { ...written, ...some } });
	const send = () => {
		if (canUse) {
			onUse(role);
		} else if (canSave && role?.at === "global" && to === "project" && !role.gone) {
			setAsking({ Ask: AskNarrow, yes: save });
		} else if (canSave) {
			void save();
		}
	};
	return (
		<form
			className={styles.detail}
			data-kurowire-role-form={role?.name ?? ""}
			id={form}
			onSubmit={(event) => {
				event.preventDefault();
				// It may be drawn in the form of the agent it is for, which isn't sent by it.
				event.stopPropagation();
				send();
			}}
		>
			<div>
				<div className={styles.box}>
					<Input
						aria-label="Name of the role"
						autoFocus={isToWrite && written.name === ""}
						data-kurowire-field="role-name"
						maxLength={NAME_MAX}
						onValueChange={(next) => change({ name: next })}
						placeholder="Name of the role"
						value={written.name}
					/>
					<TextArea
						aria-label={`What ${name || "the role"} says`}
						autoFocus={isToWrite && written.name !== ""}
						data-kurowire-field="role-text"
						maxLength={BRIEF_MAX}
						onKeyDown={sendOnEnter}
						onValueChange={(next) => change({ brief: next })}
						placeholder="For example: Look after the checkout. Read the spec before you change anything, run its tests, and say what you couldn't check."
						rows={10}
						value={written.brief}
					/>
				</div>
				<History
					draft={given.draft}
					onChange={onChange}
					onDrop={() => onSettled(role?.id ?? "")}
					role={role}
					roles={roles}
				/>
				<Beside name={name} role={role} roles={roles} to={to} />
			</div>
			<Where onPick={(next) => onChange({ ...draft, to: next })} role={role} roles={roles} to={to} />
			<Toggle
				checked={written.operator}
				hint="Agents with this role can spawn others and arrange the grid."
				label="Operator"
				name="role-operator"
				onChange={(next) => change({ operator: next })}
			/>
			<First
				draft={draft}
				onChange={(first) => onChange({ ...draft, first: first === (role?.first ?? false) ? undefined : first })}
				role={role}
				roles={roles}
			/>
			<Keeps names={role === undefined ? [] : having(role.name)} />
			<Refusal error={problem ?? error} />
			<Buttons
				{...given}
				canSend={canUse || canSave}
				form={form}
				isChanged={isChanged}
				onDelete={() => role && setAsking({ Ask: AskDelete, yes: () => remove(role) })}
				pending={pending}
				written={written}
			/>
			{asking === undefined || role === undefined ? null : (
				<asking.Ask
					onClose={() => setAsking(undefined)}
					onYes={() => void asking.yes()}
					role={role}
					roles={roles}
				/>
			)}
		</form>
	);
}

/** Whether new agents start with it, where it is kept, and which one did so far. */
function First({
	draft: { first, to },
	role,
	roles: { all, project },
	onChange,
}: {
	readonly draft: Draft;
	readonly role: SeenRole | undefined;
	readonly roles: RolesHeld;
	readonly onChange: (first: boolean) => void;
}) {
	const isOn = first ?? role?.first === true;
	const other = markedIn(
		to,
		all.filter(({ id }) => id !== role?.id),
	);
	const isEverywhere = to === "global" || to === "kurowire";
	const nearer = all.find(({ at, first: marked }) => marked && (at === "project" || at === "outer"));
	const where = isEverywhere ? "In every project that marks none of its own." : `On every grid in ${project}.`;
	return (
		<div>
			<Toggle
				checked={isOn}
				hint={`${where} You can pick another one as you spawn an agent.`}
				label="New agents start with this role"
				name="role-first"
				onChange={onChange}
			/>
			{isOn && other !== undefined ? (
				<small className={styles.instead} data-kurowire-first-instead="">
					Instead of {other.name}
				</small>
			) : null}
			{isOn && isEverywhere && nearer !== undefined ? (
				<small className={styles.instead}>Here they start with {nearer.name}</small>
			) : null}
		</div>
	);
}

interface Sent extends Given {
	/** What it sends, by its id. */
	readonly form: string;
	readonly written: Written;
	readonly isChanged: boolean;
	readonly canSend: boolean;
	readonly pending: boolean;
	readonly onDelete: () => void;
}

const Save = ({ form, canSend, pending, isChanged, onUse }: Sent) => (
	<Button
		data-kurowire-save-role=""
		iconStart={<Does.Save />}
		disabled={!canSend}
		form={form}
		hierarchy="primary"
		pending={pending}
		type="submit"
	>
		{saveWords(isChanged, onUse !== undefined)}
	</Button>
);

/** What one does with the role, and the ways out. */
const Buttons = (sent: Sent) => (useFoot() === undefined ? <InWindow {...sent} /> : <InSheet {...sent} />);

/** What is seldom done is a row there, and the button is there once there is something to save. */
function InSheet(sent: Sent) {
	const { role, roles, written, isChanged, onDelete, onCopy, onSettled, onUse } = sent;
	return (
		<>
			{role === undefined || role.gone ? null : (
				<Rows>
					{roles.may.length > 0 ? (
						<Row
							handle={{ "data-kurowire-copy-role": "" }}
							icon={<Does.Copy />}
							name="Copy"
							onPress={() => onCopy(written, role)}
						/>
					) : null}
					{role.may ? (
						<Row
							ends={true}
							handle={{ "data-kurowire-delete-role": "" }}
							icon={<Does.Delete />}
							name="Delete…"
							onPress={onDelete}
						/>
					) : null}
				</Rows>
			)}
			{isChanged || onUse !== undefined ? (
				<Ways>
					{isChanged ? (
						<Button data-kurowire-role-discard="" hierarchy="secondary" onClick={() => onSettled(role?.id ?? "")}>
							Discard
						</Button>
					) : null}
					<Save {...sent} />
				</Ways>
			) : null}
		</>
	);
}

function InWindow(sent: Sent) {
	const {
		role,
		roles: { may },
		written,
		isChanged,
		onDelete,
		onCopy,
		onSettled,
		onUse,
		onClose,
	} = sent;
	return (
		<div className={styles.detailFoot}>
			{role === undefined || role.gone ? null : (
				<>
					{role.may ? (
						<Sign
							data-kurowire-delete-role=""
							ends={true}
							Icon={Does.Delete}
							label="Delete…"
							of={role.name}
							onClick={onDelete}
						/>
					) : null}
					{may.length > 0 ? (
						<Sign
							data-kurowire-copy-role=""
							Icon={Does.Copy}
							label="Copy"
							of={role.name}
							onClick={() => onCopy(written, role)}
						/>
					) : null}
				</>
			)}
			<span className={styles.apart} />
			{isChanged && onUse === undefined ? (
				<Button data-kurowire-role-discard="" hierarchy="tertiary" onClick={() => onSettled(role?.id ?? "")}>
					Discard
				</Button>
			) : null}
			{onClose === undefined ? null : (
				<Button data-kurowire-role-close="" hierarchy="tertiary" onClick={onClose}>
					{isChanged && onUse !== undefined ? "Cancel" : "Done"}
				</Button>
			)}
			<Save {...sent} />
		</div>
	);
}

/** Where the role is offered, once there is more than one place for it. */
function Where({
	to,
	role,
	roles,
	onPick,
}: {
	readonly to: Saving["to"];
	readonly role: SeenRole | undefined;
	readonly roles: RolesHeld;
	readonly onPick: (to: Saving["to"]) => void;
}) {
	const { may, project } = roles;
	if (to === "kurowire") {
		return <p className={shared.muted}>A default: every project offers it, on every grid.</p>;
	}
	const places: readonly Saving["to"][] = role?.at === "outer" ? ["outer", ...may] : may;
	return project === undefined || places.length === 0 ? null : (
		<section className={styles.where}>
			<b>Offered in</b>
			<Choice
				handle="role-place"
				label="Offered in"
				of={places.map((place) => [place, placeWords(place, role, roles)])}
				onPick={onPick}
				value={to}
			/>
			<span className={shared.muted}>{REACH[to](project)}</span>
		</section>
	);
}

function saveWords(isChanged: boolean, isForAgent: boolean): string {
	if (!isForAgent) {
		return "Save role";
	}
	return isChanged ? "Save and use" : "Use this one";
}

/** Whom a role kept there is offered to. */
const REACH: Readonly<Record<Exclude<Saving["to"], "kurowire">, (project: string) => string>> = {
	project: (project) => `Only ${project}, on every grid in it`,
	outer: () => "Every project in it, this one too",
	global: () => "Every project, on every grid",
};
function placeWords(place: Saving["to"], role: SeenRole | undefined, { placeAbove }: RolesHeld): string {
	return { project: "Project", outer: placeAbove(role?.above ?? 1), global: "Global", kurowire: "Default" }[place];
}

/** Who on this grid has the role already, and that nothing changes for them. */
function Keeps({ names }: { readonly names: readonly string[] }) {
	const one = names.length === 1;
	return names.length === 0 ? null : (
		<p className={shared.muted} data-kurowire-having="">
			On this grid {listed(names)} {one ? "has" : "have"} this role, and {one ? "keeps" : "keep"} it as it is for{" "}
			{one ? "it" : "them"}.
		</p>
	);
}

/** What another role of its name means for one kept in `to`. */
function Beside({
	name,
	to,
	role,
	roles: { all, project },
}: {
	readonly name: string;
	readonly to: Saving["to"];
	readonly role: SeenRole | undefined;
	readonly roles: RolesHeld;
}) {
	const other = named(
		name,
		all.filter(({ id, at }) => id !== role?.id && at !== to),
	);
	if (other === undefined || other.at === "outer" || to === "outer") {
		return null;
	}
	const its = other.at === "global" ? "the global" : "the default";
	return (
		<p className={shared.muted} data-kurowire-role-beside="">
			{other.at === "project" || to === "kurowire"
				? `${other.at === "global" ? "Global" : project} has a role of this name, which is used there instead.`
				: `Used instead of ${its} ${other.name}, ${to === "project" ? `in ${project}` : "in every project"}.`}
		</p>
	);
}
