// The notes of a group by their names. A press opens one; dragged, it goes up, down or out; with Alt, the arrows move it.

import { Menu } from "@earendil-works/elanor-react";
import { type KeyboardEvent, memo } from "react";
import cells from "../cells/cells.module.css";
import { useStill } from "../kurowire.ts";
import { PinItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { PinIcon } from "../parts/pin-icon.tsx";
import { twiceIn } from "../press.ts";
import { ScopeMark } from "../scope.tsx";
import type { Pin } from "../shapes.ts";
import { useNow } from "../stores/now.ts";
import { plainWords } from "../words.ts";
import styles from "./groups.module.css";

export const Rows = ({
	group,
	notes,
	open,
	target,
	before,
}: {
	readonly group: string;
	readonly notes: readonly Pin[];
	readonly open: string | undefined;
	readonly target: boolean;
	readonly before: string | undefined;
}) => (
	<ul className={styles.rows} data-kurowire-list="" data-kurowire-scrolls="">
		{notes.map((note, at) => (
			<Row
				key={note.id}
				group={group}
				mark={markOf(note.id, before, target && at === notes.length - 1)}
				note={note}
				open={note.id === open}
			/>
		))}
	</ul>
);

/** At which side of row `id` what is dragged would come in. */
function markOf(id: string, before: string | undefined, isLast: boolean): "before" | "after" | undefined {
	if (before === undefined) {
		return isLast ? "after" : undefined;
	}
	return before === id ? "before" : undefined;
}

const Row = memo(function RowView({
	note,
	group,
	open,
	mark,
}: {
	readonly note: Pin;
	readonly group: string;
	readonly open: boolean;
	readonly mark: "before" | "after" | undefined;
}) {
	const { acts, mayEdit, now } = useStill();
	const { id, name, kind, scope, tint } = note;
	const selected = useNow(now, (value) => value.selected.has(id));
	const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
		const by = STEPS[event.key];
		if (by === undefined || event.shiftKey || event.metaKey || event.ctrlKey) {
			return;
		}
		// The grid's arrows move what is selected on it.
		event.preventDefault();
		event.nativeEvent.stopPropagation();
		if (event.altKey) {
			acts.orderNote(id, by);
			return;
		}
		const row = event.currentTarget.closest("li");
		const next = by === 1 ? row?.nextElementSibling : row?.previousElementSibling;
		next?.querySelector("button")?.focus();
	};
	return (
		<li
			className={styles.row}
			data-kurowire-note-id={id}
			data-kurowire-note-row={name}
			data-mark={mark}
			data-open={open ? "" : undefined}
			data-selected={selected ? "" : undefined}
			data-tint={tint}
		>
			<button
				aria-current={open ? "true" : undefined}
				className={styles.press}
				onClick={() => acts.read(group, id)}
				onDoubleClick={({ currentTarget }) => {
					if (twiceIn(currentTarget)) {
						acts.focus(id);
					}
				}}
				onKeyDown={onKeyDown}
				onPointerDown={(event) => acts.grab({ kind: "take", id }, event)}
				title={plainWords(name)}
				type="button"
			>
				<PinIcon kind={kind} />
				<span>{plainWords(name)}</span>
				{scope === "global" ? <ScopeMark scope={scope} /> : null}
			</button>
			{mayEdit ? (
				<div className={`${cells.acts} ${styles.acts}`} onPointerDown={(event) => event.stopPropagation()}>
					<DotsMenu handle="menu" label={`${name}'s menu`}>
						<PinItems menu={Menu} pin={note} />
					</DotsMenu>
				</div>
			) : null}
		</li>
	);
});
const STEPS: Readonly<Record<string, 1 | -1>> = { ArrowDown: 1, ArrowUp: -1 };
