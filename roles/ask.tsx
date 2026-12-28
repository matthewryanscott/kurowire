// What is asked before a role is deleted, or taken from every project but one.

import { Does } from "../action-icons.tsx";
import { Ask } from "../dialogs/ask.tsx";
import type { RolesHeld } from "./held.ts";
import { named } from "./here.ts";
import type { SeenRole } from "./kept.ts";

interface Given {
	readonly role: SeenRole;
	readonly roles: RolesHeld;
	readonly onYes: () => void;
	readonly onClose: () => void;
}

export function AskDelete({ role, roles, onYes, onClose }: Given) {
	const { all, project, placeAbove } = roles;
	const next = named(
		role.name,
		all.filter(({ id }) => id !== role.id),
	);
	const where = {
		project: `in ${project ?? "Global"}`,
		outer: `in ${placeAbove(role.above)}`,
		global: "in any project",
		kurowire: "in any project",
	};
	return (
		<Ask
			name="delete-role"
			onClose={onClose}
			onYes={() => {
				onClose();
				onYes();
			}}
			title={`Delete the role “${role.name}”?`}
			icon={<Does.Delete />}
			yes="Delete role"
		>
			<ul>
				<li>No grid {where[role.at]} offers it any more.</li>
				{next === undefined ? null : (
					<li>{next.at === "kurowire" ? "The default" : "The other one"} of that name is offered instead.</li>
				)}
				<li>Agents that have it keep it, as it is for them.</li>
				{role.first ? <li>New agents don't start with it any more.</li> : null}
				<li>It can be put back: the last ones deleted are at the end of the list.</li>
			</ul>
		</Ask>
	);
}

export function AskNarrow({ role, roles: { project, all }, onYes, onClose }: Given) {
	return (
		<Ask
			ends={false}
			name="narrow-role"
			onClose={onClose}
			onYes={() => {
				onClose();
				onYes();
			}}
			over={all.some(({ id, at }) => id === role.id && at === "global") ? undefined : "It isn't global any more."}
			title={`Keep “${role.name}” in ${project} only?`}
			yes={`Keep it in ${project} only`}
		>
			<ul>
				<li>Other projects don't offer it any more.</li>
				<li>Agents there that have it keep it, as it is for them.</li>
				<li>You can make it global again.</li>
			</ul>
		</Ask>
	);
}
