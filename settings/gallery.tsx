// The protocols there are, drawn: in the settings, where a press puts one on the grid, and on the library's page.

import { useAction } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { DeleteSaved } from "../dialogs/delete.tsx";
import type { Context } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { isBuiltIn, ownFirst } from "../library.ts";
import styles from "../protocols.module.css";
import type { Protocol } from "../shapes.ts";
import { Sketch } from "../sketch.tsx";

export type RemoveProtocol = (id: string, ctx: Context) => Promise<unknown>;

export function Gallery({
	protocols,
	onRemove,
	onPress,
	pending = false,
	applying,
}: {
	readonly protocols: readonly Protocol[];
	/** Deletes one saved here; left out: this person may not. */
	readonly onRemove: RemoveProtocol | undefined;
	/** Puts one on the grid; left out: there is none, or this person may not. */
	readonly onPress?: ((plan: Protocol) => void) | undefined;
	readonly pending?: boolean;
	/** The id of the one that is being put on. */
	readonly applying?: string | undefined;
}) {
	const action = useAction();
	const [deleting, setDeleting] = useState<Protocol>();
	const remove = async ({ id }: Protocol) => {
		const { kind } = await action.run(async (ctx) => onRemove?.(id, ctx));
		if (kind === "done") {
			setDeleting(undefined);
		}
	};
	return (
		<>
			<div className={styles.gallery}>
				{ownFirst(protocols).map((plan) => {
					const drawn = (
						<>
							<Sketch plan={plan} />
							<strong>{applying === plan.id ? "Setting up…" : plan.name}</strong>
							<span>{plan.description}</span>
						</>
					);
					return (
						<article className={styles.plan} key={plan.id}>
							{onPress === undefined ? (
								<div className={styles.planPress} data-kurowire-protocol={plan.name}>
									{drawn}
								</div>
							) : (
								<button
									aria-label={`Put ${plan.name} on the grid`}
									className={styles.planPress}
									data-kurowire-protocol={plan.name}
									disabled={pending}
									onClick={() => onPress(plan)}
									type="button"
								>
									{drawn}
								</button>
							)}
							{isBuiltIn(plan.id) || onRemove === undefined ? null : (
								<button className={shared.textButton} onClick={() => setDeleting(plan)} type="button">
									Delete…
								</button>
							)}
						</article>
					);
				})}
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
