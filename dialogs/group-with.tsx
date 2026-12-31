// What notes are put on one card with: a group of their sector, or another note there. By the keys alone, too.

import { Input } from "@earendil-works/elanor-react";
import { DescriptionIcon } from "@earendil-works/pi-roam/v1/web";
import { useState } from "react";
import { folded } from "../board/names.ts";
import { loosePins } from "../board/spots.ts";
import { groupWith } from "../board.ts";
import { NotesIcon } from "../icons.tsx";
import shared from "../kurowire.module.css";
import { type Data, useKurowire } from "../kurowire.ts";
import { isOfWord } from "../parts/composing.ts";
import { counted, firstOf } from "../words.ts";
import styles from "./dialogs.module.css";
import { Frame, useCaretFirst } from "./frame.tsx";
import { PickRow } from "./pick-row.tsx";

const STEPS: Readonly<Record<string, number>> = { ArrowDown: 1, ArrowUp: -1 };

/** The groups first, then the notes by themselves; none that `ids` are in or that is one of them. */
function targetsOf(data: Data, ids: readonly string[]) {
	const sector = data.pins.find(({ id }) => ids.includes(id))?.sector;
	const own = ids.length === 1 ? groupWith(data, ids[0] ?? "")?.id : undefined;
	return [
		...data.groups.filter((group) => group.sector === sector && group.id !== own),
		...loosePins(data).filter((pin) => pin.sector === sector && !ids.includes(pin.id)),
	];
}

export function GroupWithDialog({ ids, onClose }: { readonly ids: readonly string[]; readonly onClose: () => void }) {
	const hasCaret = useCaretFirst();
	const { acts, data } = useKurowire();
	const [query, setQuery] = useState("");
	const [at, setAt] = useState(0);
	const names = data.pins.filter(({ id }) => ids.includes(id)).map(({ name }) => name);
	const all = targetsOf(data, ids);
	const found = all.filter(({ name }) => name.toLowerCase().includes(folded(query)));
	const pick = (index: number) => {
		const target = found[index];
		if (target !== undefined) {
			onClose();
			acts.groupNotes(ids, target.id);
		}
	};
	return (
		<Frame name="group-with" onClose={onClose} title={`Group ${firstOf(names)} with`}>
			<Input
				aria-label="Group or note"
				autoFocus={hasCaret}
				data-kurowire-field="group-with"
				onKeyDown={(event) => {
					if (isOfWord(event)) {
						return;
					}
					const step = STEPS[event.key];
					if (step !== undefined) {
						setAt((now) => Math.max(Math.min(now + step, found.length - 1), 0));
					} else if (event.key === "Enter") {
						pick(at);
					} else {
						return;
					}
					event.preventDefault();
				}}
				onValueChange={(value) => {
					setQuery(value);
					setAt(0);
				}}
				placeholder="A group or a note"
				value={query}
			/>
			<div className={styles.pickList}>
				{found.map((one, index) => (
					<PickRow current={hasCaret && index === at} key={one.id} onPick={() => pick(index)}>
						{"notes" in one ? <NotesIcon /> : <DescriptionIcon />}
						<span>{one.name}</span>
						<small>{"notes" in one ? counted(one.notes.length, "note") : ""}</small>
					</PickRow>
				))}
				{found.length === 0 ? (
					<p className={shared.muted}>
						{all.length === 0 ? "There is no other one in this sector." : "None by that name in this sector."}
					</p>
				) : null}
			</div>
			<p className={shared.muted}>What you pick decides who sees them.</p>
		</Frame>
	);
}
