// The library's own page: the roles and protocols every grid offers, and the way to delete the ones saved here.

import { type ThingViewProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { LibraryKind } from "./contract.ts";
import { DeleteSaved } from "./dialogs/delete.tsx";
import glances from "./glance/glance.module.css";
import shared from "./kurowire.module.css";
import styles from "./library.module.css";
import { isBuiltIn, ownFirst } from "./library.ts";
import plans from "./protocols.module.css";
import { Sketch } from "./sketch.tsx";

export const LIBRARY_READ = ["roles", "protocols"] as const;

const Operator = () => (
	<span className={glances.role} data-operator="">
		Operator
	</span>
);

interface Deleting {
	readonly what: "protocol" | "role";
	readonly id: string;
	readonly name: string;
}

export function LibraryScreen({ held }: ThingViewProps<typeof LibraryKind, typeof LIBRARY_READ>) {
	const { roles, protocols } = held.data;
	const { edit } = held.can;
	const action = useAction(held);
	const [deleting, setDeleting] = useState<Deleting>();
	const mine = (id: string) => edit !== undefined && !isBuiltIn(id);
	const remove = async ({ what, id }: Deleting) => {
		if (edit === undefined) {
			return;
		}
		const { kind } = await action.run((ctx) =>
			what === "protocol" ? edit.removeProtocol({ id }, ctx) : edit.removeRole({ id }, ctx),
		);
		if (kind === "done") {
			setDeleting(undefined);
		}
	};
	return (
		<div className={styles.library} data-kurowire-library="">
			<p className={shared.muted}>
				Places to start from, on every Kurowire grid. Change anything once it is there, and save your own: a role
				from an agent's dialog, a protocol from a grid.
			</p>
			<h2>Protocols</h2>
			<div className={plans.gallery}>
				{ownFirst(protocols).map((plan) => (
					<article className={plans.plan} key={plan.id}>
						<div className={plans.planPress}>
							<Sketch plan={plan} />
							<strong>{plan.name}</strong>
							<span>{plan.description}</span>
						</div>
						{mine(plan.id) ? (
							<button
								className={shared.textButton}
								onClick={() => setDeleting({ what: "protocol", id: plan.id, name: plan.name })}
								type="button"
							>
								Delete…
							</button>
						) : null}
					</article>
				))}
			</div>
			<h2>Roles</h2>
			<ul className={styles.roles}>
				{ownFirst(roles).map((role) => (
					<li key={role.id}>
						<strong>
							{role.name} {role.operator ? <Operator /> : null}
						</strong>
						<p className={shared.muted}>
							{role.brief ||
								"No brief. An operator can spawn agents and arrange the grid; what it does with that is yours to say."}
						</p>
						{mine(role.id) ? (
							<button
								className={shared.textButton}
								onClick={() => setDeleting({ what: "role", id: role.id, name: role.name })}
								type="button"
							>
								Delete…
							</button>
						) : null}
					</li>
				))}
			</ul>
			{deleting === undefined ? null : (
				<DeleteSaved
					isThere={[...protocols, ...roles].some(({ id }) => id === deleting.id)}
					error={action.error}
					name={deleting.name}
					onClose={() => setDeleting(undefined)}
					onYes={() => void remove(deleting)}
					pending={action.pending}
					what={deleting.what}
				/>
			)}
		</div>
	);
}
