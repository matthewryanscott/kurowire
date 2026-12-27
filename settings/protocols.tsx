// The protocols, to put on the grid or to delete, and the way to save what is on it as one.

import { Button } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Refusal, useCalls } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import type { Protocol } from "../shapes.ts";
import { Gallery, type RemoveProtocol } from "./gallery.tsx";
import styles from "./settings.module.css";

export function ProtocolsSection({
	protocols,
	onRemove,
	leave,
	onClose,
}: {
	readonly protocols: readonly Protocol[];
	readonly onRemove: RemoveProtocol | undefined;
	/** Goes on to something else than the settings, once what isn't saved in them may be lost. */
	readonly leave: (then: () => void) => void;
	readonly onClose: () => void;
}) {
	const { acts, data, sector, mayEdit } = useKurowire();
	const { pending, error, run } = useCalls(onClose);
	const [applying, setApplying] = useState<string>();
	/** Nothing is in the sector yet, so there is nothing to save either. */
	const isEmpty = [...data.agents, ...data.pins].every((each) => each.sector !== sector);
	const apply = async (plan: Protocol) => {
		setApplying(plan.id);
		const first = await acts.putOn(plan, sector, (call) => run(call));
		setApplying(undefined);
		if (first === undefined) {
			return;
		}
		if (isEmpty) {
			acts.fit();
		} else {
			acts.show(sector, first);
		}
	};
	return (
		<>
			<p className={shared.muted}>
				{mayEdit
					? "A press puts one in this sector, beside what is there, and Undo takes it off again. Its agents wait until you write to one of them."
					: "Crews to start from. Who may change this grid can put one on it."}
			</p>
			{mayEdit ? (
				<Button
					className={styles.start}
					disabled={isEmpty}
					hierarchy="secondary"
					onClick={() => leave(() => acts.open({ kind: "saveProtocol" }))}
				>
					Save this sector as one…
				</Button>
			) : null}
			<Gallery
				applying={applying}
				onPress={mayEdit ? (plan) => leave(() => void apply(plan)) : undefined}
				onRemove={onRemove}
				pending={pending}
				protocols={protocols}
			/>
			<Refusal error={error} />
		</>
	);
}
