// What an agent, a note, a link or the grid offers: the same items in a card's own menu and in a right click's.

import {
	DescriptionIcon,
	ForumIcon,
	HistoryIcon,
	InboxIcon,
	LanIcon,
	LayersIcon,
	useCommandKeys,
	useLinks,
	ViewAgendaIcon,
} from "@earendil-works/pi-roam/v1/web";
import type { ComponentType, ReactNode } from "react";
import { Does } from "./action-icons.tsx";
import { crewsOf } from "./board/crews.ts";
import { groupWith } from "./board.ts";
import { foldedCrews, isCollapsed, type Kind } from "./collapsed.ts";
import { COMMANDS } from "./commands.ts";
import type { Point } from "./geometry.ts";
import { CellIcon, CollapseIcon, ExpandIcon, NotesIcon } from "./icons.tsx";
import styles from "./kurowire.module.css";
import { useKurowire } from "./kurowire.ts";
import { usePhone } from "./phone/form.ts";
import { ScopeItems } from "./scope.tsx";
import type { Agent, Cell, Group, Link, Pin } from "./shapes.ts";
import { isAtWork, movedAtWork } from "./stake.ts";
import { TintItems } from "./tints.tsx";
import { VIEW_KIND } from "./view-card.ts";
import { counted, wordFor } from "./words.ts";

/** What an item says and does. */
export interface ItemProps {
	readonly icon?: ReactNode;
	readonly children?: ReactNode;
	readonly className?: string | undefined;
	readonly onClick?: () => void;
	readonly "aria-label"?: string;
	readonly [handle: `data-${string}`]: string | undefined;
}
/** What a menu is made of: Elanor's, its context menu, or the rows of a sheet (`sheets/menu-rows.tsx`). */
export interface Parts {
	readonly Item: ComponentType<ItemProps>;
	readonly Separator: ComponentType;
	readonly Group: ComponentType<{ readonly className?: string | undefined; readonly children?: ReactNode }>;
	readonly GroupLabel: ComponentType<{ readonly children?: ReactNode }>;
}
type Of<T> = T & { readonly menu: Parts };

export function Keys({ of }: { readonly of: keyof typeof COMMANDS }) {
	const keys = useCommandKeys(COMMANDS[of]);
	const isPhone = usePhone();
	return keys === null || isPhone ? null : <kbd className={styles.keys}>{keys}</kbd>;
}

/**
 * An item with its keys at its end. They are part of its words, not its adornment: Elanor gives that an icon's width, and
 * keys stick out of it.
 */
export function KeyItem({
	menu: M,
	keys,
	children,
	...item
}: Of<{ readonly keys: keyof typeof COMMANDS }> & ItemProps) {
	return (
		<M.Item {...item}>
			<span className={styles.keyed}>
				<span>{children}</span>
				<Keys of={keys} />
			</span>
		</M.Item>
	);
}

/** What it says of `count` cards; `open`: one of them is. */
function collapseWords(count: number, open: boolean): string {
	if (count > 1) {
		return `${open ? "Collapse" : "Open"} ${count} cards`;
	}
	return open ? "Collapse" : "Open the card";
}

/** Collapses the cards `ids`, or opens them where all are collapsed. No card is on a phone: what one shows goes by its width. */
function CollapseItem({ ids, kind, menu: M }: Of<{ readonly ids: readonly string[]; readonly kind: Kind }>) {
	const { acts } = useKurowire();
	const isPhone = usePhone();
	const open = !ids.every((id) => isCollapsed({ id, kind }));
	return isPhone ? null : (
		<KeyItem
			menu={M}
			keys="collapse"
			icon={open ? <CollapseIcon /> : <ExpandIcon />}
			onClick={() => acts.collapse(ids, open)}
		>
			{collapseWords(ids.length, open)}
		</KeyItem>
	);
}

/** What stands behind the name of an action that asks before it does something. */
const asking = (asks: boolean): string => (asks ? "…" : "");

/** The most sectors a menu has room for. */
const SECTORS = 8;

/** The other sectors there are to move `ids` to, which are in `from`. On a phone they have a sheet of their own. */
function SectorItems({
	ids,
	from,
	asks,
	onMove,
	menu: M,
}: Of<{
	readonly ids: readonly string[];
	readonly from: string;
	/** Whether moving it there asks first. */
	readonly asks?: (sector: string) => boolean;
	readonly onMove: (sector: string) => void;
}>) {
	const { acts, data } = useKurowire();
	const isPhone = usePhone();
	const others = data.sectors.filter((sector) => sector.id !== from && sector.state === "ready");
	if (isPhone && others.length > 0) {
		return (
			<M.Item icon={<Does.Move />} onClick={() => acts.open({ kind: "toSector", ids })}>
				Move to another sector…
			</M.Item>
		);
	}
	return others.length === 0 ? null : (
		<M.Group>
			<M.GroupLabel>Move to sector</M.GroupLabel>
			{others.slice(0, SECTORS).map((sector) => (
				<M.Item icon={<Does.Move />} key={sector.id} onClick={() => onMove(sector.id)}>
					{sector.name}
					{asking(asks?.(sector.id) === true)}
				</M.Item>
			))}
		</M.Group>
	);
}

export function AgentItems({ agent, menu: M }: Of<{ readonly agent: Agent }>) {
	const { acts, data, statuses, selected } = useKurowire();
	const links = useLinks();
	const crew = crewsOf(data).get(agent.id)?.length ?? 0;
	const folded = foldedCrews().includes(agent.id);
	// A menu on one of several selected agents is for them all.
	const ids = selected.has(agent.id)
		? data.agents.filter((each) => selected.has(each.id)).map((each) => each.id)
		: [agent.id];
	const many = ids.length > 1;
	const inCell = agent.cell !== null;
	const what = many ? `${ids.length} agents` : agent.name;
	return (
		<>
			{many ? (
				<M.Item icon={<InboxIcon />} onClick={() => acts.open({ kind: "write", ids })}>
					Write to {what}…
				</M.Item>
			) : (
				<>
					<KeyItem menu={M} keys="focus" icon={<Does.OpenLarge />} onClick={() => acts.focus(agent.id)}>
						Open large
					</KeyItem>
					<M.Item icon={<Does.Edit />} onClick={() => acts.open({ kind: "agent", id: agent.id })}>
						Edit role and name…
					</M.Item>
					<M.Item icon={<HistoryIcon />} onClick={() => acts.open({ kind: "daemons", to: agent.id })}>
						Start a daemon…
					</M.Item>
					<M.Item icon={<Does.GoTo />} onClick={() => links.open({ kind: "workspace", workspace: agent.id })}>
						Go to its session
					</M.Item>
				</>
			)}
			{inCell ? null : <CollapseItem ids={ids} kind="agent" menu={M} />}
			{crew === 0 ? null : (
				<M.Item icon={<LanIcon />} onClick={() => acts.foldCrew(agent.id, !folded)}>
					{folded ? "Show" : "Fold"} the {crew === 1 ? "agent" : `${crew} agents`} it leads
				</M.Item>
			)}
			{ids.some((id) => isAtWork(statuses, id)) ? (
				<M.Item icon={<Does.Stop />} onClick={() => acts.stop(ids)}>
					Stop {what}…
				</M.Item>
			) : null}
			<M.Separator />
			{many ? (
				<KeyItem menu={M} keys="cell" icon={<CellIcon />} onClick={() => acts.cell(ids)}>
					Group into a cell
				</KeyItem>
			) : null}
			{inCell ? (
				<M.Item icon={<Does.TakeOff />} onClick={() => acts.letOut(ids)}>
					Take out of its cell
				</M.Item>
			) : null}
			<SectorItems
				asks={(sector) => movedAtWork({ data, statuses }, ids, sector).length > 0}
				from={agent.sector}
				ids={ids}
				menu={M}
				onMove={(sector) => acts.move(ids, sector)}
			/>
			<M.Separator />
			<KeyItem menu={M} keys="remove" icon={<Does.Delete />} onClick={() => acts.remove(ids)}>
				Remove {what}…
			</KeyItem>
			<M.Item icon={<Does.TakeOff />} onClick={() => acts.remove(ids, false)}>
				Take off the grid, keep {many ? "the sessions" : "the session"}…
			</M.Item>
		</>
	);
}

/** Where that leads, for who has "Open" above it. */
const placeOf = (pin: Pin): string => (wordFor([pin]) === "note" ? "Go to its document" : "Open it in Pi");

export function PinItems({ pin, menu: M }: Of<{ readonly pin: Pin }>) {
	const { acts, data, selected, workspace } = useKurowire();
	const links = useLinks();
	// On one of several that are selected, they are all meant.
	const those = selected.has(pin.id) ? data.pins.filter(({ id }) => selected.has(id)) : [pin];
	const ids = those.map(({ id }) => id);
	const group = groupWith(data, pin.id);
	/** How many are meant, before what is done to them; one goes without saying. */
	const many = ids.length > 1 ? `${counted(ids.length, wordFor(those))} ` : "";
	const isPhone = usePhone();
	return (
		<>
			{isPhone ? null : (
				<KeyItem menu={M} keys="focus" icon={<Does.OpenLarge />} onClick={() => acts.focus(pin.id)}>
					Open large
				</KeyItem>
			)}
			<M.Item icon={<Does.GoTo />} onClick={() => links.open({ kind: "thing", workspace, thing: pin.thing })}>
				{isPhone ? placeOf(pin) : "Go to it"}
			</M.Item>
			{group === undefined ? <CollapseItem ids={[pin.id]} kind="pin" menu={M} /> : null}
			<M.Separator />
			<KeepItems group={group} menu={M} those={those} />
			<TintItems menu={M} of={those} />
			<M.Separator />
			{/* In a group that says who sees it, but for a global one. */}
			{pin.kind !== VIEW_KIND && (group === undefined || pin.scope === "global") ? (
				<>
					<ScopeItems menu={M} pin={pin} />
					<M.Separator />
				</>
			) : null}
			<SectorItems from={pin.sector} ids={ids} menu={M} onMove={(sector) => acts.moveNotes(ids, sector)} />
			{those.every((one) => one.kind === VIEW_KIND) ? null : (
				<M.Item icon={<Does.Export />} onClick={() => acts.open({ kind: "export", ids })}>
					{many === "" ? "Export" : `Export ${many.trim()}`}…
				</M.Item>
			)}
			<KeyItem menu={M} keys="remove" icon={<Does.TakeOff />} onClick={() => acts.remove(ids)}>
				Take {many}off the grid…
			</KeyItem>
			{those.some((one) => one.kind === VIEW_KIND) ? null : (
				<M.Item
					className={styles.ends}
					data-kurowire-delete-note=""
					icon={<Does.Delete />}
					onClick={() => acts.open({ kind: "deleteNotes", ids })}
				>
					Delete {those.length === 1 ? wordFor(those) : counted(those.length, wordFor(those))}…
				</M.Item>
			)}
		</>
	);
}

/** Notes put on one card, or on one that is there; and out of it. */
function KeepItems({
	those,
	group,
	menu: M,
}: Of<{ readonly those: readonly Pin[]; readonly group: Group | undefined }>) {
	const { acts } = useKurowire();
	const ids = those.map(({ id }) => id);
	return (
		<>
			{ids.length > 1 ? (
				<KeyItem menu={M} keys="cell" icon={<NotesIcon />} onClick={() => acts.groupNotes(ids)}>
					Group {counted(ids.length, wordFor(those))}
				</KeyItem>
			) : null}
			<M.Item icon={<NotesIcon />} onClick={() => acts.open({ kind: "groupWith", ids })}>
				{group === undefined ? "Add to a group…" : "Move to another group…"}
			</M.Item>
			{group === undefined ? null : (
				<M.Item icon={<Does.Ungroup />} onClick={() => acts.takeOutNotes(ids)}>
					Take {ids.length > 1 ? `${counted(ids.length, wordFor(those))} ` : ""}out of the group
				</M.Item>
			)}
		</>
	);
}

/** What an item does, and what comes of it below that. */
const Said = ({ words, more }: { readonly words: string; readonly more: string }) => (
	<span className={styles.said}>
		{words}
		<small>{more}</small>
	</span>
);

export function GroupItems({ group, menu: M }: Of<{ readonly group: Group }>) {
	const { acts, data } = useKurowire();
	const isPhone = usePhone();
	const notes = data.pins.filter(({ id }) => group.notes.includes(id));
	return (
		<>
			<M.Item icon={<Does.Edit />} onClick={() => acts.open({ kind: "renameGroup", id: group.id })}>
				Rename…
			</M.Item>
			<TintItems menu={M} of={[group]} />
			<M.Separator />
			<ScopeItems menu={M} pin={group} />
			<M.Separator />
			<SectorItems
				from={group.sector}
				ids={[group.id]}
				menu={M}
				onMove={(sector) => acts.moveNotes([group.id], sector)}
			/>
			{notes.every((one) => one.kind === VIEW_KIND) ? null : (
				<M.Item icon={<Does.Export />} onClick={() => acts.open({ kind: "export", ids: [group.id] })}>
					Export…
				</M.Item>
			)}
			<KeyItem menu={M} keys="ungroup" icon={<Does.Ungroup />} onClick={() => acts.ungroupNotes(group.id)}>
				{isPhone ? (
					<Said more={`Each ${wordFor(notes)} on a card of its own`} words="Ungroup" />
				) : (
					`Ungroup, keep the ${wordFor(notes)}s`
				)}
			</KeyItem>
			<KeyItem menu={M} keys="remove" icon={<Does.TakeOff />} onClick={() => acts.remove([group.id])}>
				Take all of it off the grid…
			</KeyItem>
			{notes.some((one) => one.kind === VIEW_KIND) ? null : (
				<M.Item
					className={styles.ends}
					icon={<Does.Delete />}
					onClick={() => acts.open({ kind: "deleteNotes", ids: group.notes })}
				>
					Delete {counted(notes.length, wordFor(notes))}…
				</M.Item>
			)}
		</>
	);
}

export function LinkItems({ link, menu: M }: Of<{ readonly link: Link }>) {
	const { acts } = useKurowire();
	return (
		<M.Item icon={<Does.TakeOff />} onClick={() => acts.unlink(link.a, link.b)}>
			Cut the uplink
		</M.Item>
	);
}

export function CellItems({ cell, menu: M }: Of<{ readonly cell: Cell }>) {
	const { acts, data, statuses } = useKurowire();
	const members = data.agents.filter((agent) => agent.cell === cell.id).map((agent) => agent.id);
	const running = members.filter((id) => isAtWork(statuses, id));
	return (
		<>
			{members.length === 0 ? null : (
				<KeyItem
					menu={M}
					keys="write"
					icon={<ForumIcon />}
					onClick={() => acts.open({ kind: "write", ids: members, cell: cell.id })}
				>
					Give it something to do…
				</KeyItem>
			)}
			<M.Item icon={<Does.Edit />} onClick={() => acts.open({ kind: "cell", id: cell.id })}>
				Edit goal, lead and notes…
			</M.Item>
			<M.Item icon={<Does.Make />} onClick={() => acts.open({ kind: "agent", cell: cell.id })}>
				Spawn an agent in it…
			</M.Item>
			{running.length === 0 ? null : (
				<M.Item icon={<Does.Stop />} onClick={() => acts.stop(running)}>
					Stop the cell…
				</M.Item>
			)}
			<M.Separator />
			<KeyItem menu={M} keys="ungroup" icon={<Does.TakeOff />} onClick={() => acts.ungroup(cell.id)}>
				Dissolve it, keep the agents…
			</KeyItem>
			<KeyItem menu={M} keys="remove" icon={<Does.Delete />} onClick={() => acts.remove([cell.id])}>
				Remove it{members.length === 0 ? "" : " and its agents"}…
			</KeyItem>
		</>
	);
}

/** The empty grid's, at the point pressed. */
export function GridItems({ at, menu: M, extra }: Of<{ readonly at: Point; readonly extra: ReactNode }>) {
	const { acts } = useKurowire();
	return (
		<>
			<KeyItem menu={M} keys="addAgent" icon={<Does.Make />} onClick={() => acts.open({ kind: "agent", at })}>
				Spawn agent…
			</KeyItem>
			<KeyItem menu={M} keys="addNote" icon={<DescriptionIcon />} onClick={() => acts.open({ kind: "note", at })}>
				Add note…
			</KeyItem>
			<M.Item icon={<CellIcon />} onClick={() => acts.open({ kind: "cell", at })}>
				New cell…
			</M.Item>
			<M.Item icon={<LayersIcon />} onClick={() => acts.open({ kind: "existing", at })}>
				Add something already here…
			</M.Item>
			<KeyItem
				menu={M}
				keys="protocols"
				icon={<ViewAgendaIcon />}
				onClick={() => acts.open({ kind: "settings", at: "protocols" })}
			>
				Protocols…
			</KeyItem>
			<M.Separator />
			{extra}
		</>
	);
}
