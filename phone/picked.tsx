// The thumb's line while one picks several cards: how many they are, and what can be done with all of them.

import { CloseIcon, ForumIcon, LinkIcon } from "@earendil-works/pi-roam/v1/web";
import type { ReactNode } from "react";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { useKurowire } from "../kurowire.ts";
import styles from "./line.module.css";

const Act = ({
	name,
	children,
	onPress,
}: {
	readonly name: string;
	readonly children: ReactNode;
	readonly onPress: () => void;
}) => (
	<button aria-label={name} onClick={onPress} type="button">
		{children}
	</button>
);

export function Picked({
	onClose,
	onLink,
}: {
	readonly onClose: () => void;
	readonly onLink: (ids: readonly string[]) => void;
}) {
	const { acts, data, mayEdit, selected } = useKurowire();
	const ids = [...selected];
	const agents = data.agents.filter(({ id }) => selected.has(id)).map(({ id }) => id);
	const notes = data.pins.filter(({ id }) => selected.has(id)).map(({ id }) => id);
	const isSome = ids.length > 1;
	/** Does it, and one looks at the map again. */
	const andClose = (act: () => void) => () => {
		act();
		onClose();
	};
	return (
		<div className={styles.picked} data-kurowire-foot="" data-kurowire-picked={ids.length} data-kurowire-solid="">
			<Act name="Stop picking" onPress={onClose}>
				<CloseIcon />
			</Act>
			<strong>{ids.length === 0 ? "Tap cards to pick them" : `${ids.length} picked`}</strong>
			{agents.length === 0 || agents.length < ids.length ? null : (
				<Act name="Write to them" onPress={() => acts.open({ kind: "write", ids: agents })}>
					<ForumIcon />
				</Act>
			)}
			{isSome && mayEdit ? (
				<Act name="Uplink them" onPress={andClose(() => onLink(ids))}>
					<LinkIcon />
				</Act>
			) : null}
			{isSome && mayEdit && agents.length === ids.length ? (
				<Act name="Group them into a cell" onPress={andClose(() => acts.cell(agents))}>
					<CellIcon />
				</Act>
			) : null}
			{isSome && mayEdit && notes.length === ids.length ? (
				<Act name="Put them on one card" onPress={andClose(() => acts.groupNotes(notes))}>
					<NotesIcon />
				</Act>
			) : null}
		</div>
	);
}
