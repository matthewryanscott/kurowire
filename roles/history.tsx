// What became of a role: who changed it last, what it was before an operator did, and whether somebody else saved or
// deleted it while one writes in it.

import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { Does } from "../action-icons.tsx";
import { changeOf } from "../defaults.ts";
import shared from "../kurowire.module.css";
import type { Draft } from "./drafts.ts";
import type { RolesHeld } from "./held.ts";
import type { SeenRole } from "./kept.ts";
import { whoOf } from "./reading.tsx";
import styles from "./roles.module.css";

interface Given {
	/** What is saved; `undefined`: a new one, or one that isn't there any more. */
	readonly role: SeenRole | undefined;
	/** What is written and not saved; `undefined`: nothing. */
	readonly draft: Draft | undefined;
	readonly roles: RolesHeld;
	readonly onChange: (draft: Draft) => void;
	/** Lets go of what is written. */
	readonly onDrop: () => void;
}

export function History({ role, draft, roles, onChange, onDrop }: Given) {
	if (role === undefined) {
		// It had been saved, and even the way back is gone: with its project's library, or as one of many deleted since.
		return draft?.seen === undefined ? null : (
			<p className={styles.warning} data-kurowire-role-meanwhile="">
				This role was deleted meanwhile. Save makes it a new one.
			</p>
		);
	}
	if (draft !== undefined && draft.seen !== role.saved) {
		return <Meanwhile onDrop={onDrop} role={role} />;
	}
	if (draft?.isBack === "before") {
		return (
			<p className={shared.muted} data-kurowire-role-history="">
				This is what it was before {role.by?.name || "an operator"} changed it. Save puts it back.
			</p>
		);
	}
	if (draft?.isBack === "default") {
		return (
			<p className={shared.muted} data-kurowire-role-history="">
				This is Kurowire's text. Save sets it back.
			</p>
		);
	}
	return role.by === null ? null : (
		<Last isWritten={draft !== undefined} onChange={onChange} role={role} roles={roles} />
	);
}

/** Somebody saved or deleted it while one writes. */
const Meanwhile = ({ role, onDrop }: { readonly role: SeenRole; readonly onDrop: () => void }) => (
	<p className={styles.warning} data-kurowire-role-meanwhile="">
		<span>
			{role.gone ? "Deleted" : "Changed"} meanwhile by {whoOf(role)}.{" "}
			{role.gone ? "Save brings it back with what you wrote." : "Save puts what you wrote in its place."}
		</span>
		<button className={shared.textButton} onClick={onDrop} type="button">
			{role.gone ? "Leave it deleted" : "Show what is saved"}
		</button>
	</p>
);

/** Who saved it last. What a person had left it as before an operator did is a press away, to be saved again. */
function Last({
	role,
	roles,
	isWritten,
	onChange,
}: Pick<Given, "roles" | "onChange"> & { readonly role: SeenRole; readonly isWritten: boolean }) {
	const { before, by, saved } = role;
	const original = role.at === "kurowire" ? changeOf("role", role)?.original : undefined;
	const setBack = () => {
		if (original !== undefined) {
			const { name, brief, operator } = original;
			onChange({ written: { name, brief, operator }, to: "kurowire", seen: saved, isBack: "default" });
		}
	};
	const showBefore = () => {
		if (before !== null) {
			const { name, brief, operator } = before.role;
			const { at } = before;
			const to = (at === "project" || at === "global") && roles.may.includes(at) ? at : role.at;
			onChange({ written: { name, brief, operator }, to, seen: saved, isBack: "before" });
		}
	};
	return (
		<p className={styles.history} data-kurowire-role-history="">
			<span>
				{by?.kind === "operator" && before === null ? "Made" : "Saved"} by {whoOf(role)}, <TimeAgo at={saved} />
			</span>
			{before === null || isWritten ? null : (
				<button className={shared.textButton} data-kurowire-role-before="" onClick={showBefore} type="button">
					<Does.Undo /> Show what it was before
				</button>
			)}
			{original === undefined || isWritten ? null : (
				<button className={shared.textButton} data-kurowire-role-original="" onClick={setBack} type="button">
					<Does.SetBack /> Set back to Kurowire's text
				</button>
			)}
		</p>
	);
}
