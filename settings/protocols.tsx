// The protocols, to put on the grid or to delete, and the way to save what is on it as one.

import { Button } from "@earendil-works/elanor-react";
import { useState } from "react";
import { Does } from "../action-icons.tsx";
import { Refusal, useCalls, Ways } from "../dialogs/frame.tsx";
import shared from "../kurowire.module.css";
import { useKurowire } from "../kurowire.ts";
import { usePhone } from "../phone/form.ts";
import type { Protocol } from "../shapes.ts";
import { Gallery, type LibraryHeld } from "./gallery.tsx";
import styles from "./settings.module.css";

/** What a press does, and what comes of it. */
const HOW = {
	desk: "Press one to put it in this sector. Its agents wait until you write to one of them.",
	phone: "A crew, put in this sector at once. It waits until you write to one of them.",
};

export function ProtocolsSection({
	library,
	leave,
	onClose,
}: {
	readonly library: LibraryHeld;
	/** Goes on to something else than the settings, once what isn't saved in them may be lost. */
	readonly leave: (then: () => void) => void;
	readonly onClose: () => void;
}) {
	const { acts, data, sector, mayEdit } = useKurowire();
	const isPhone = usePhone();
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
	const save = (
		<Button
			className={styles.start}
			iconStart={<Does.SavePlan />}
			disabled={isEmpty}
			hierarchy="secondary"
			onClick={() => leave(() => acts.open({ kind: "saveProtocol" }))}
		>
			Save this sector as one…
		</Button>
	);
	return (
		<>
			<p className={shared.muted}>
				{mayEdit
					? HOW[isPhone ? "phone" : "desk"]
					: "Crews to start from. Who may change this grid can put one on it."}
			</p>
			{mayEdit && !isPhone ? save : null}
			{mayEdit && isPhone ? <Ways>{save}</Ways> : null}
			<Gallery
				applying={applying}
				library={library}
				onPress={mayEdit ? (plan) => leave(() => void apply(plan)) : undefined}
				pending={pending}
			/>
			<Refusal error={error} />
		</>
	);
}
