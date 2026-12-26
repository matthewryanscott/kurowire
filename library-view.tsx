// A library's own page: the roles there are at its place and, on Pi's own, the protocols every grid offers.

import { type ThingViewProps, useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import type { LibraryKind } from "./contract.ts";
import { DeleteSaved } from "./dialogs/delete.tsx";
import shared from "./kurowire.module.css";
import styles from "./library.module.css";
import { isBuiltIn, ownFirst } from "./library.ts";
import plans from "./protocols.module.css";
import { useRoles } from "./roles/held.ts";
import { RolesPage } from "./roles/window.tsx";
import type { Protocol } from "./shapes.ts";
import { Sketch } from "./sketch.tsx";

export const LIBRARY_READ = ["protocols"] as const;

type Props = ThingViewProps<typeof LibraryKind, typeof LIBRARY_READ>;

export function LibraryScreen({ held, workspace }: Props) {
	const roles = useRoles(workspace);
	const { protocols } = held.data;
	return (
		<div className={styles.library} data-kurowire-library="">
			<h2>Roles</h2>
			<RolesPage roles={roles} />
			{roles.project === undefined ? <Protocols held={held} protocols={protocols} /> : null}
		</div>
	);
}

/** Those of every project; one saved here can be deleted. */
function Protocols({ held, protocols }: Pick<Props, "held"> & { readonly protocols: readonly Protocol[] }) {
	const { edit } = held.can;
	const action = useAction(held);
	const [deleting, setDeleting] = useState<Protocol>();
	const remove = async ({ id }: Protocol) => {
		const { kind } = await action.run((ctx) => edit?.removeProtocol({ id }, ctx));
		if (kind === "done") {
			setDeleting(undefined);
		}
	};
	return (
		<>
			<h2>Protocols</h2>
			<p className={shared.muted}>
				Crews to start from, on every Kurowire grid. Change anything once it is there, and save your own from a
				grid.
			</p>
			<div className={plans.gallery}>
				{ownFirst(protocols).map((plan) => (
					<article className={plans.plan} key={plan.id}>
						<div className={plans.planPress}>
							<Sketch plan={plan} />
							<strong>{plan.name}</strong>
							<span>{plan.description}</span>
						</div>
						{edit === undefined || isBuiltIn(plan.id) ? null : (
							<button className={shared.textButton} onClick={() => setDeleting(plan)} type="button">
								Delete…
							</button>
						)}
					</article>
				))}
			</div>
			{deleting === undefined ? null : (
				<DeleteSaved
					error={action.error}
					isThere={protocols.some(({ id }) => id === deleting.id)}
					name={deleting.name}
					onClose={() => setDeleting(undefined)}
					onYes={() => void remove(deleting)}
					pending={action.pending}
				/>
			)}
		</>
	);
}
