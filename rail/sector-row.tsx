// One sector in the list: a press shows it, a double click names it anew, and its menu does the rest.

import { Menu, Tooltip } from "@earendil-works/elanor-react";
import { type MouseEvent, type ReactElement, useLayoutEffect, useRef, useState } from "react";
import { Does } from "../action-icons.tsx";
import { useKurowire } from "../kurowire.ts";
import { DotsMenu } from "../parts/dots-menu.tsx";
import { Rename } from "../parts/rename.tsx";
import { twiceIn } from "../press.ts";
import type { Sector } from "../shapes.ts";
import { factsOf } from "./git-signs.tsx";
import styles from "./rail.module.css";
import { SectorSign, SectorWords, useTold } from "./sector-words.tsx";

/** What a sector is, for who points at it. */
const KIND: Record<Sector["kind"], string> = {
	core: "The project's own folder and branch",
	worktree: "A git worktree: its own branch, in its own folder",
	shared: "Works in the project's folder, without a worktree",
};

export function SectorRow({
	sector,
	folded,
	over,
}: {
	readonly sector: Sector;
	readonly folded: boolean;
	readonly over: boolean;
}) {
	const { acts, mayEdit, sector: at } = useKurowire();
	const [naming, setNaming] = useState(false);
	const { id, name, hue, kind, state } = sector;
	const isCore = kind === "core";
	const shown = at === id;
	const told = useTold(sector);
	const row = useRef<HTMLLIElement>(null);
	// Come to by the keys, by an agent's word or just opened, it may be out of sight in a long list.
	useLayoutEffect(() => {
		if (shown) {
			row.current?.scrollIntoView({ block: "nearest" });
		}
	}, [shown]);
	const says = told.lines.map(({ lead, text }) => `${lead} ${text}`.trim());
	const onDoubleClick = ({ currentTarget }: MouseEvent) => {
		if (mayEdit && !isCore && twiceIn(currentTarget)) {
			setNaming(true);
		}
	};
	return (
		<li
			className={styles.sector}
			data-hue={hue}
			data-kurowire-mark={told.mark === "" ? undefined : told.mark}
			data-kurowire-to-sector={id}
			data-over={over ? "" : undefined}
			data-shown={shown ? "" : undefined}
			data-state={state}
			ref={row}
		>
			<ByKeys says={[KIND[kind], ...factsOf(kind, told.git).map((fact) => fact.says)]}>
				<button
					aria-current={shown ? "true" : undefined}
					className={styles.sectorPress}
					data-kurowire-show-sector={name}
					onClick={() => acts.show(id)}
					onDoubleClick={onDoubleClick}
					title={folded ? [name, ...says].join("\n") : undefined}
					type="button"
				>
					{folded ? (
						<SectorSign kind={kind} mark={told.mark} />
					) : (
						<SectorWords naming={naming} sector={sector} told={told} title={`${name}\n${KIND[kind]}`} />
					)}
				</button>
			</ByKeys>
			{naming ? (
				<Rename
					className={styles.renameSector}
					name={name}
					onClose={() => setNaming(false)}
					onRename={(next) => void acts.run((edit, ctx) => edit.updateSector({ id, name: next }, ctx))}
				/>
			) : null}
			{folded || !mayEdit || isCore || state !== "ready" ? null : (
				<SectorMenu onRename={() => setNaming(true)} sector={sector} />
			)}
		</li>
	);
}

/** What the signs on a card say where they are pointed at, for one who comes to the card by the keys. */
function ByKeys({ says, children }: { readonly says: readonly string[]; readonly children: ReactElement }) {
	const [open, setOpen] = useState(false);
	return (
		<Tooltip.Root onOpenChange={(opens, { reason }) => setOpen(opens && reason === "trigger-focus")} open={open}>
			<Tooltip.Trigger render={children} />
			<Tooltip.Portal>
				<Tooltip.Positioner side="right">
					<Tooltip.Popup data-kurowire-look="">
						{says.map((each) => (
							<div key={each}>{each}</div>
						))}
					</Tooltip.Popup>
				</Tooltip.Positioner>
			</Tooltip.Portal>
		</Tooltip.Root>
	);
}

function SectorMenu({
	sector: { id, name, kind },
	onRename,
}: {
	readonly sector: Sector;
	readonly onRename: () => void;
}) {
	const { acts } = useKurowire();
	return (
		<div className={styles.sectorMenu}>
			<DotsMenu align="start" handle="sector-menu" label={`${name}'s menu`} value={name}>
				<Menu.Item icon={<Does.Edit />} onClick={onRename}>
					Rename
				</Menu.Item>
				{kind === "worktree" ? (
					<Menu.Item icon={<Does.Merge />} onClick={() => acts.open({ kind: "merge", sector: id })}>
						Merge…
					</Menu.Item>
				) : null}
				<Menu.Separator />
				<Menu.Item icon={<Does.TakeOff />} onClick={() => acts.open({ kind: "close", sector: id })}>
					Close sector…
				</Menu.Item>
			</DotsMenu>
		</div>
	);
}
