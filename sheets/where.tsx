// Where to, on a phone: who is in this sector and what stands there, with a search over the whole grid, and the other
// sectors. A press goes there.

import { SearchIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { folded } from "../board/names.ts";
import { loosePins } from "../board/spots.ts";
import { membersOf } from "../board.ts";
import { PinIcon } from "../cards/pin-card.tsx";
import { Choice, Frame } from "../dialogs/frame.tsx";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { type Data, useKurowire } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { useForYou } from "../phone/line.tsx";
import { orderOf, type Page } from "../phone/order.ts";
import { counted } from "../words.ts";
import { AgentRow } from "./agent-row.tsx";
import { useGrowing } from "./growing.ts";
import { Heading, Row, Rows } from "./row.tsx";
import { SectorRows } from "./sector-rows.tsx";
import styles from "./where.module.css";

type Part = "here" | "sectors";

export function WhereSheet({
	part = "here",
	at,
	onClose,
}: {
	readonly part?: Part | undefined;
	/** Whom one is with now. */
	readonly at: string | undefined;
	readonly onClose: () => void;
}) {
	const { data, sector } = useKurowire();
	const [shown, setShown] = useState<Part>(part);
	const name = data.sectors.find(({ id }) => id === sector)?.name ?? "";
	return (
		<Frame
			name="where"
			onClose={onClose}
			parts={
				<Choice
					handle="where"
					label="Where to"
					of={[
						["here", `In ${name}`],
						["sectors", "Sectors"],
					]}
					onPick={setShown}
					value={shown}
				/>
			}
			title="Where to"
		>
			{shown === "sectors" ? <SectorRows onClose={onClose} /> : <Here at={at} onClose={onClose} />}
		</Frame>
	);
}

/** One row: a card, as one goes from one to the next by a swipe, or a note below its group. */
interface Entry {
	readonly page: Page;
	/** Whether it stands below what it is in. */
	readonly isIn: boolean;
}

/** All that stands in `sector`. */
function entriesIn(data: Data, sector: string): readonly Entry[] {
	const isHere = (one: { readonly sector: string }) => one.sector === sector;
	const order = orderOf(
		[...data.agents.filter((agent) => isHere(agent) && agent.cell === null), ...loosePins(data).filter(isHere)],
		data.cells.filter(isHere).map((cell) => ({ cell, members: membersOf(data, cell.id), notes: [] })),
		data.groups
			.filter(isHere)
			.map((group) => ({ group, notes: group.notes.flatMap((id) => data.pins.find((pin) => pin.id === id) ?? []) })),
	);
	return order.flatMap((page): readonly Entry[] =>
		page.kind === "group"
			? [
					{ page, isIn: false },
					...page.view.notes.map((pin): Entry => ({ page: { kind: "note", id: pin.id, pin }, isIn: true })),
				]
			: [{ page, isIn: page.kind === "agent" && page.agent.cell !== null }],
	);
}

/** What is said of `page`: its name, what it is found by, and where it is. */
function factsOf(page: Page): { readonly name: string; readonly words: string; readonly sector: string } {
	switch (page.kind) {
		case "agent": {
			const { name, role, sector } = page.agent;
			return { name, words: folded(`${name} ${role}`), sector };
		}
		case "cell":
			return { ...page.view.cell, words: folded(page.view.cell.name) };
		case "group":
			return { ...page.view.group, words: folded(page.view.group.name) };
		case "note":
			return { ...page.pin, words: folded(page.pin.name) };
	}
}
const isNote = ({ page: { kind } }: Entry): boolean => kind === "note" || kind === "group";

function Here({ at, onClose }: { readonly at: string | undefined; readonly onClose: () => void }) {
	const { data, sector } = useKurowire();
	const [query, setQuery] = useState("");
	const asked = folded(query);
	const isAll = asked !== "";
	const all = useMemo(() => {
		const others = data.sectors.filter(({ id }) => isAll && id !== sector);
		return [sector, ...others.map(({ id }) => id)].flatMap((each) => entriesIn(data, each));
	}, [data, sector, isAll]);
	const found = isAll ? all.filter(({ page }) => factsOf(page).words.includes(asked)) : all;
	return (
		<>
			<label className={styles.search}>
				<SearchIcon />
				<input
					aria-label="Find by name or role"
					autoComplete="off"
					data-kurowire-field="where"
					enterKeyHint="search"
					onChange={({ target }) => setQuery(target.value)}
					placeholder={all.length > MANY ? `Find among ${all.length}` : "Find by name or role"}
					type="search"
					value={query}
				/>
			</label>
			<Found
				agents={found.filter((entry) => !isNote(entry))}
				at={at}
				isAll={isAll}
				key={isAll ? "found" : "here"}
				notes={found.filter(isNote)}
				onClose={onClose}
			/>
		</>
	);
}
/** From how many on it is said how many there are to find. */
const MANY = 40;

function Found({
	agents,
	notes,
	at,
	isAll,
	onClose,
}: {
	readonly agents: readonly Entry[];
	readonly notes: readonly Entry[];
	readonly at: string | undefined;
	/** Whether they are from all sectors: each says which it is in. */
	readonly isAll: boolean;
	readonly onClose: () => void;
}) {
	const { acts, data, sector: shown } = useKurowire();
	const list = useRef<HTMLDivElement>(null);
	const forYou = useForYou();
	const waiting = isAll ? [] : forYou.map(({ agent }) => agent);
	const here = agents.findIndex(({ page }) => page.id === at);
	const many = useGrowing(agents.length + notes.length, here + AROUND);
	// Where one is comes into sight, before anything is painted.
	useLayoutEffect(() => {
		list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
	}, []);
	const go = (id: string) => {
		onClose();
		acts.focus(id);
	};
	const nameOf = (sector: string) => data.sectors.find(({ id }) => id === sector)?.name;
	const whereOf = (sector: string) => (isAll ? nameOf(sector) : undefined);
	const rowOf = (entry: Entry) => (
		<EntryRow at={at} key={entry.page.id} onGo={go} where={whereOf(factsOf(entry.page).sector)} {...entry} />
	);
	const people = agents.filter(({ page }) => page.kind === "agent").length;
	return (
		<div ref={list}>
			<Rows>
				{waiting.length === 0 ? null : <Heading count={waiting.length}>For you</Heading>}
				{waiting.map((agent) => (
					<AgentRow
						agent={agent}
						key={agent.id}
						onPick={({ id }) => go(id)}
						where={agent.sector === shown ? undefined : nameOf(agent.sector)}
					/>
				))}
				{agents.length === 0 ? null : <Heading count={people}>Agents</Heading>}
				{agents.slice(0, many).map(rowOf)}
				{notes.length === 0 || many <= agents.length ? null : <Heading count={notes.length}>Notes</Heading>}
				{notes.slice(0, Math.max(0, many - agents.length)).map(rowOf)}
			</Rows>
			{agents.length + notes.length === 0 ? (
				<p className={styles.nobody}>{isAll ? "Nobody by that name." : "Nobody is here yet."}</p>
			) : null}
		</div>
	);
}
/** So many rows are drawn after the one one is at. */
const AROUND = 8;

function EntryRow({
	page,
	isIn,
	at,
	where,
	onGo,
}: Entry & {
	readonly at: string | undefined;
	readonly where: string | undefined;
	readonly onGo: (id: string) => void;
}) {
	const { id } = page;
	const its = { isHere: id === at, name: factsOf(page).name, onPress: () => onGo(id) };
	switch (page.kind) {
		case "agent":
			return <AgentRow agent={page.agent} isHere={its.isHere} isIn={isIn} onPick={its.onPress} where={where} />;
		case "cell":
			return (
				<div className={styles.entry} data-hue={page.view.cell.hue}>
					<Row icon={<CellIcon />} line={where ?? (page.view.cell.goal || undefined)} {...its} />
				</div>
			);
		case "group":
			return (
				<div className={styles.entry} data-tint={page.view.group.tint ?? "none"}>
					<Row icon={<NotesIcon />} line={where ?? counted(page.view.notes.length, "note")} {...its} />
				</div>
			);
		case "note":
			return (
				<div className={styles.entry} data-in={flag(isIn)} data-tint={page.pin.tint ?? "none"}>
					<Row icon={<PinIcon kind={page.pin.kind} />} line={where} {...its} />
				</div>
			);
	}
}
