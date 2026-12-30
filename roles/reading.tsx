// A role one can't change as it is: one of somewhere one may only look, or one that was deleted.

import { Button } from "@earendil-works/elanor-react";
import { useAction } from "@earendil-works/pi-roam/v1/web";
import { TimeAgo } from "@earendil-works/pi-roam/v1/web/sessions";
import { Does } from "../action-icons.tsx";
import { Refusal, Ways } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useFoot } from "../sheets/frame.tsx";
import { worded } from "../words.ts";
import type { RolesHeld } from "./held.ts";
import type { SeenRole, Written } from "./kept.ts";
import { PlaceTag } from "./list.tsx";
import styles from "./roles.module.css";

/** Who changed a role last: a person, or an operator and whom it acted for. */
export function whoOf({ by }: Pick<SeenRole, "by">): string {
	if (by === null || by.name === "") {
		return "somebody";
	}
	return by.kind === "person" ? by.name : `${by.name}, an operator${by.for === "" ? "" : ` of ${by.for}`}`;
}

export function Reading({
	role,
	roles,
	onCopy,
	onPick,
	onClose,
}: {
	readonly role: SeenRole;
	readonly roles: RolesHeld;
	readonly onCopy: (written: Written, from: SeenRole) => void;
	readonly onPick: (id: string) => void;
	readonly onClose: (() => void) | undefined;
}) {
	const { pending, error, run } = useAction();
	const { at, name, brief, operator, gone } = role;
	const putBack = async () => {
		const { kind } = await run(() => roles.putBack(role));
		if (kind === "done") {
			onPick(role.id);
		}
	};
	const isInSheet = useFoot() !== undefined;
	const does = (
		<>
			{gone ? (
				<Button
					data-kurowire-put-back=""
					iconStart={<Does.Restore />}
					hierarchy="primary"
					onClick={() => void putBack()}
					pending={pending}
				>
					Put it back
				</Button>
			) : null}
			{gone || roles.may.length === 0 ? null : (
				<Button
					data-kurowire-copy-role=""
					iconStart={<Does.Copy />}
					hierarchy="primary"
					onClick={() => onCopy(role, role)}
				>
					Make a copy
				</Button>
			)}
		</>
	);
	return (
		<section className={styles.detail} data-kurowire-role-reading={name}>
			<h2>
				{/* A sheet is named by it. */}
				{isInSheet ? null : <span>{name}</span>}
				<PlaceTag at={at} />
			</h2>
			<p className={shared.muted}>
				{gone ? (
					<>
						Deleted by {whoOf(role)}, <TimeAgo at={role.saved} />. Nobody is offered it now.
					</>
				) : (
					whyFixed(role, roles)
				)}
			</p>
			<div className={styles.words}>
				{brief || (operator ? "It says nothing: such an agent does what you ask of it." : "It says nothing yet.")}
			</div>
			<p className={shared.muted}>
				{operator ? "Operator: can spawn agents and arrange the grid." : "Not an operator: it spawns nobody."}
			</p>
			<Refusal error={error === undefined ? undefined : worded(error)} />
			{isInSheet ? (
				<Ways>{does}</Ways>
			) : (
				<div className={styles.detailFoot}>
					<span className={styles.apart} />
					{onClose === undefined ? null : (
						<Button hierarchy="tertiary" onClick={onClose}>
							Done
						</Button>
					)}
					{does}
				</div>
			)}
		</section>
	);
}

/** Why `role` can't be changed, and what can be done instead. */
function whyFixed({ at, above }: SeenRole, { may, project, placeAbove }: RolesHeld): string {
	const copy = may.length === 0 ? "" : " A copy is yours to change, and is used instead of it.";
	const where = { project: project ?? "Global", outer: placeAbove(above), global: "Global", kurowire: "Global" }[at];
	return `Who has Editor in ${where} can change this one.${copy}`;
}
