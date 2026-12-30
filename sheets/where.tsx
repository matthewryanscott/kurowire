// Where to, on a phone: who is in this sector and what stands there, with a search over the whole grid, and the other
// sectors. A press goes there.

import { SearchIcon } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { folded } from "../board/names.ts";
import { loosePins } from "../board/spots.ts";
import { PinIcon } from "../cards/pin-card.tsx";
import { Choice, Frame } from "../dialogs/frame.tsx";
import { WAITS } from "../grid/acts.ts";
import { CellIcon, NotesIcon } from "../icons.tsx";
import { type Data, doing, useKurowire } from "../kurowire.ts";
import type { Agent, Cell, Group, Pin } from "../shapes.ts";
import { useStatuses } from "../stores/statuses.ts";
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

/** One of a list: somebody, or something, with the name it is found by. */
type Entry =
	| { readonly kind: "agent"; readonly one: Agent; readonly isIn: boolean }
	| { readonly kind: "cell"; readonly one: Cell }
	| { readonly kind: "group"; readonly one: Group }
	| { readonly kind: "pin"; readonly one: Pin; readonly isIn: boolean };

/** All that stands in `sector`, each cell before who is in it, each group before its notes; all of the grid without one. */
function entriesOf(data: Data, sector: string | undefined): { readonly agents: Entry[]; readonly notes: Entry[] } {
	const isHere = (one: { readonly sector: string }) => sector === undefined || one.sector === sector;
	const agents = data.agents.filter(isHere);
	const loose = new Set(loosePins(data).map(({ id }) => id));
	return {
		agents: [
			...agents.filter(({ cell }) => cell === null).map((one): Entry => ({ kind: "agent", one, isIn: false })),
			...data.cells
				.filter(isHere)
				.flatMap((cell): Entry[] => [
					{ kind: "cell", one: cell },
					...agents
						.filter((agent) => agent.cell === cell.id)
						.map((one): Entry => ({ kind: "agent", one, isIn: true })),
				]),
		],
		notes: [
			...data.groups
				.filter(isHere)
				.flatMap((group): Entry[] => [
					{ kind: "group", one: group },
					...data.pins
						.filter(({ id }) => group.notes.includes(id))
						.map((one): Entry => ({ kind: "pin", one, isIn: true })),
				]),
			...data.pins
				.filter((pin) => isHere(pin) && loose.has(pin.id))
				.map((one): Entry => ({ kind: "pin", one, isIn: false })),
		],
	};
}

const wordsOf = ({ kind, one }: Entry): string => folded(kind === "agent" ? `${one.name} ${one.role}` : one.name);

function Here({ at, onClose }: { readonly at: string | undefined; readonly onClose: () => void }) {
	const { data, sector } = useKurowire();
	const [query, setQuery] = useState("");
	const asked = folded(query);
	const { agents, notes } = useMemo(() => entriesOf(data, asked === "" ? sector : undefined), [data, sector, asked]);
	const has = (entry: Entry) => asked === "" || wordsOf(entry).includes(asked);
	const many = agents.length + notes.length;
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
					placeholder={many > MANY ? `Find among ${many}` : "Find by name or role"}
					type="search"
					value={query}
				/>
			</label>
			<Found
				agents={agents.filter(has)}
				at={at}
				isAll={asked !== ""}
				key={asked === "" ? "here" : "found"}
				notes={notes.filter(has)}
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
	const kurowire = useKurowire();
	const { acts, data, statuses } = kurowire;
	useStatuses(statuses);
	const list = useRef<HTMLDivElement>(null);
	const waiting = isAll
		? []
		: agents.flatMap((entry) =>
				entry.kind === "agent" && WAITS.has(doing(kurowire, entry.one.id).tone) ? [entry.one] : [],
			);
	const here = agents.findIndex(({ one }) => one.id === at);
	const many = useGrowing(agents.length + notes.length, here + AROUND);
	// Where one is comes into sight, before anything is painted.
	useLayoutEffect(() => {
		list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
	}, []);
	const go = (id: string) => {
		onClose();
		acts.focus(id);
	};
	const whereOf = (sector: string) => (isAll ? data.sectors.find(({ id }) => id === sector)?.name : undefined);
	const rowOf = (entry: Entry) => (
		<EntryRow at={at} entry={entry} key={entry.one.id} onGo={go} where={whereOf(entry.one.sector)} />
	);
	const people = agents.filter(({ kind }) => kind === "agent").length;
	return (
		<div ref={list}>
			<Rows>
				{waiting.length === 0 ? null : <Heading count={waiting.length}>For you</Heading>}
				{waiting.map((agent) => (
					<AgentRow agent={agent} key={agent.id} onPick={({ id }) => go(id)} />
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
	entry,
	at,
	where,
	onGo,
}: {
	readonly entry: Entry;
	readonly at: string | undefined;
	readonly where: string | undefined;
	readonly onGo: (id: string) => void;
}) {
	const isHere = entry.one.id === at;
	const press = () => onGo(entry.one.id);
	switch (entry.kind) {
		case "agent":
			return <AgentRow agent={entry.one} isHere={isHere} isIn={entry.isIn} onPick={press} where={where} />;
		case "cell":
			return (
				<div className={styles.entry} data-hue={entry.one.hue}>
					<Row
						icon={<CellIcon />}
						isHere={isHere}
						line={where ?? (entry.one.goal || undefined)}
						name={entry.one.name}
						onPress={press}
					/>
				</div>
			);
		case "group":
			return (
				<div className={styles.entry} data-tint={entry.one.tint ?? "none"}>
					<Row
						icon={<NotesIcon />}
						isHere={isHere}
						line={where ?? counted(entry.one.notes.length, "note")}
						name={entry.one.name}
						onPress={press}
					/>
				</div>
			);
		case "pin":
			return (
				<div className={styles.entry} data-in={entry.isIn ? "" : undefined} data-tint={entry.one.tint ?? "none"}>
					<Row
						icon={<PinIcon kind={entry.one.kind} />}
						isHere={isHere}
						line={where}
						name={entry.one.name}
						onPress={press}
					/>
				</div>
			);
	}
}
