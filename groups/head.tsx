// The head of a group: its name, how many notes, who sees them, and its menu. And all of that from far away.

import { Menu } from "@earendil-works/elanor-react";
import { type MouseEvent, type PointerEvent, useState } from "react";
import cells from "../cells/cells.module.css";
import held from "../glance/held.module.css";
import { GroupHeld } from "../glance/held.tsx";
import { NotesIcon } from "../icons.tsx";
import { useStill } from "../kurowire.ts";
import { GroupItems } from "../menus.tsx";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { FromAfar } from "../parts/from-afar.tsx";
import { Rename } from "../parts/rename.tsx";
import { twiceIn } from "../press.ts";
import { ScopeTag } from "../scope.tsx";
import type { Group, Pin } from "../shapes.ts";
import { counted, plainWords } from "../words.ts";
import styles from "./groups.module.css";

interface Shown {
	readonly group: Group;
	readonly size: number;
	readonly onGrab: (event: PointerEvent) => void;
}

export function Head({ group, size, onGrab }: Shown) {
	const { mayEdit } = useStill();
	return (
		<header className={`${cells.head} ${styles.head}`} data-kurowire-group-head="" onPointerDown={onGrab}>
			<span aria-hidden="true" className={cells.mark}>
				<NotesIcon />
			</span>
			<div className={cells.who}>
				<Name group={group} />
				<span className={`${cells.under} ${styles.under}`}>
					{counted(size, "note")}
					<ScopeTag pin={group} />
				</span>
			</div>
			{mayEdit ? (
				<div className={cells.acts} onPointerDown={(event) => event.stopPropagation()}>
					<DotsMenu handle="group-menu" label={`${group.name}'s menu`}>
						<GroupItems group={group} menu={Menu} />
					</DotsMenu>
				</div>
			) : null}
		</header>
	);
}

/** Its name; pressed twice, it is written anew. */
function Name({ group: { id, name } }: { readonly group: Group }) {
	const { acts, mayEdit } = useStill();
	const [naming, setNaming] = useState(false);
	return naming ? (
		<Rename
			className={cells.rename}
			name={name}
			onClose={() => setNaming(false)}
			onRename={(next) => acts.renameGroup(id, next)}
		/>
	) : (
		<button
			data-kurowire-drags=""
			className={cells.name}
			disabled={!mayEdit}
			onDoubleClick={({ currentTarget }) => {
				if (twiceIn(currentTarget)) {
					setNaming(true);
				}
			}}
			title={mayEdit ? "Double-click to rename" : undefined}
			type="button"
		>
			{plainWords(name)}
		</button>
	);
}

/**
 * As a cell is seen from there: what it is called, and its notes, each with what it begins with. Pressed twice, one opens large.
 * `isBrief`: there is room for its name alone.
 */
export function FarGroup({
	group: { id, name },
	notes,
	isBrief,
	onGrab,
}: Pick<Shown, "group" | "onGrab"> & { readonly notes: readonly Pin[]; readonly isBrief: boolean }) {
	const { acts } = useStill();
	const hands = {
		onDoubleClick: ({ target }: MouseEvent) => {
			const row = target instanceof Element ? target.closest<HTMLElement>("[data-row]") : null;
			if (row?.dataset.row !== undefined && twiceIn(row)) {
				acts.focus(row.dataset.row);
			}
		},
		onPointerDown: onGrab,
	};
	return (
		<div className={`${cells.far} ${styles.far}`} {...hands}>
			<FromAfar className={held.fills} id={id}>
				<GroupHeld corner="cell" id={id} isBrief={isBrief} name={name} notes={notes} />
			</FromAfar>
		</div>
	);
}
