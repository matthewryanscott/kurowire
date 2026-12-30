// Everything that isn't the map or a card comes up from below, as wide as the screen: Elanor's drawer, as Pi's own sheets
// are. One frame for all of them.

import { Button, Drawer, Input, SegmentedControl, Switch, TextArea } from "@earendil-works/elanor-react";
import { createContext, type ReactNode, useContext, useEffect, useMemo, useRef, useState } from "react";
import { AgentIcon, CellIcon, FreezeIcon, NotesIcon, SectorIcon, ThemeIcon } from "../../../icons.tsx";
import { Kuro } from "../../../kuro.tsx";
import { StepsBar } from "../../../parts/steps-bar.tsx";
import { THEMES } from "../../../themes/list.ts";
import type { Theme } from "../../../themes/theme.ts";
import { enter } from "./back.ts";
import { faceOf, lineOf, Sign, WORD } from "./cards.tsx";
import type { Look } from "./look.ts";
import styles from "./phone.module.css";
import {
	AddIcon,
	ArrowBackIcon,
	AutoAwesomeIcon,
	CheckIcon,
	ChevronRightIcon,
	CloseIcon,
	DeleteIcon,
	DescriptionIcon,
	EditIcon,
	FolderIcon,
	HistoryIcon,
	LanIcon,
	LayersIcon,
	MonitoringIcon,
	SearchIcon,
	SettingsIcon,
	StopCircleIcon,
	TerminalIcon,
	ViewAgendaIcon,
} from "./pi.ts";
import type { Camera, Stage } from "./stage.ts";
import { type Agent, forYouIn, type Item, type Note, PROTOCOLS, ROLES, type Sector } from "./world.ts";

const Closing = createContext<(then?: () => void) => void>(() => undefined);
/** Closes the sheet one is in; what is to happen begins at once, while it goes. */
export const useClose = () => useContext(Closing);

export function Sheet({
	title,
	head,
	parts,
	foot,
	tall = false,
	onClose,
	children,
}: {
	readonly title: string;
	/** What stands in the title's place. */
	readonly head?: ReactNode;
	/** What stands under the title and stays there. */
	readonly parts?: ReactNode;
	/** What it is there for, in reach of the thumb. */
	readonly foot?: ReactNode;
	/** Over the whole screen, as Pi's `SheetFrame` is on a phone; else as high as what is in it, as its `RowSheet`. */
	readonly tall?: boolean;
	readonly onClose: () => void;
	readonly children: ReactNode;
}) {
	const [open, setOpen] = useState(true);
	const leave = useRef<() => void>(undefined);
	useEffect(() => {
		leave.current = enter(() => setOpen(false));
	}, []);
	const close = (then?: () => void) => {
		leave.current?.();
		setOpen(false);
		then?.();
	};
	return (
		<Drawer.Root
			onOpenChange={(opens) => (opens ? undefined : close())}
			onOpenChangeComplete={(isOpen) => (isOpen ? undefined : onClose())}
			open={open}
		>
			<Drawer.VirtualKeyboardProvider>
				<Drawer.Portal>
					<Drawer.Backdrop />
					<Drawer.Viewport className={styles.sheetView} data-tall={tall ? "" : undefined}>
						<Drawer.Popup
							className={styles.sheet}
							data-kurowire-look=""
							data-sheet=""
							data-tall={tall ? "" : undefined}
						>
							<Closing.Provider value={close}>
								{tall ? null : <span aria-hidden="true" className={styles.handle} />}
								<header className={styles.sheetHead}>
									{head ?? <Drawer.Title className={styles.sheetTitle}>{title}</Drawer.Title>}
									{head === undefined ? null : <Drawer.Title className={styles.unseen}>{title}</Drawer.Title>}
									{tall ? <Drawer.Close render={<Button hierarchy="tertiary" />}>Close</Drawer.Close> : null}
								</header>
								{parts}
								<div className={styles.sheetBody}>{children}</div>
								{foot === undefined ? null : <footer className={styles.sheetFoot}>{foot}</footer>}
							</Closing.Provider>
						</Drawer.Popup>
					</Drawer.Viewport>
				</Drawer.Portal>
			</Drawer.VirtualKeyboardProvider>
		</Drawer.Root>
	);
}
/** Two or more things one sheet holds, side by side at its top. */
const Parts = <T extends string>({
	label,
	of,
	at,
	onPick,
}: {
	readonly label: string;
	readonly of: readonly (readonly [T, string])[];
	readonly at: T;
	readonly onPick: (part: T) => void;
}) => (
	<div className={styles.parts}>
		<SegmentedControl.Root aria-label={label} onValueChange={([next]) => next && onPick(next as T)} value={[at]}>
			{of.map(([each, words]) => (
				<SegmentedControl.Item key={each} value={each}>
					{words}
				</SegmentedControl.Item>
			))}
		</SegmentedControl.Root>
	</div>
);

/** One row: what it is, in words, and what stands at its end. */
export function Row({
	icon,
	name,
	line,
	end,
	ends = false,
	isHere = false,
	onPress,
}: {
	readonly icon?: ReactNode;
	readonly name: ReactNode;
	readonly line?: ReactNode;
	readonly end?: ReactNode;
	/** It ends something for good. */
	readonly ends?: boolean;
	readonly isHere?: boolean;
	readonly onPress?: () => void;
}) {
	return (
		<button
			aria-current={isHere ? "true" : undefined}
			className={styles.row}
			data-ends={ends ? "" : undefined}
			onClick={onPress}
			type="button"
		>
			{icon}
			<span className={styles.rowWords}>
				<strong>{name}</strong>
				{line === undefined ? null : <small>{line}</small>}
			</span>
			{end}
		</button>
	);
}
const Toggle = ({
	name,
	line,
	on,
	onTurn,
}: {
	readonly name: string;
	readonly line?: string;
	readonly on: boolean;
	readonly onTurn: (on: boolean) => void;
}) => (
	<label className={styles.row}>
		<span className={styles.rowWords}>
			<strong>{name}</strong>
			{line === undefined ? null : <small>{line}</small>}
		</span>
		<Switch.Root checked={on} onCheckedChange={onTurn}>
			<Switch.Thumb />
		</Switch.Root>
	</label>
);

// ---- Where to: who is here, and the other sectors

export function GoSheet({
	items,
	sectors,
	sector,
	at,
	begins,
	onOpen,
	onSector,
	onMerge,
	onClose,
}: {
	/** Everything of the grid. */
	readonly items: readonly Item[];
	readonly sectors: readonly Sector[];
	readonly sector: Sector;
	readonly at: string | undefined;
	readonly begins: "here" | "sectors";
	readonly onOpen: (item: Item) => void;
	readonly onSector: (id: string) => void;
	readonly onMerge: (id: string) => void;
	readonly onClose: () => void;
}) {
	const [part, setPart] = useState(begins);
	const [query, setQuery] = useState("");
	const asked = query.trim().toLowerCase();
	const here = items.filter((item) => item.sector === sector.id);
	const found =
		asked === ""
			? here
			: items.filter((item) =>
					`${item.name} ${item.kind === "agent" ? item.role : ""}`.toLowerCase().includes(asked),
				);
	return (
		<Sheet
			onClose={onClose}
			parts={
				<Parts
					at={part}
					label="Where to"
					of={[
						["here", `In ${sector.name}`],
						["sectors", "Sectors"],
					]}
					onPick={setPart}
				/>
			}
			tall={true}
			title="Where to"
		>
			{part === "sectors" ? (
				<Sectors onMerge={onMerge} onSector={onSector} sector={sector.id} sectors={sectors} />
			) : (
				<>
					<label className={styles.search}>
						<SearchIcon />
						<input
							aria-label="Find by name or role"
							autoComplete="off"
							enterKeyHint="search"
							onChange={({ target }) => setQuery(target.value)}
							placeholder={here.length > 40 ? `Find among ${here.length}` : "Find by name or role"}
							type="search"
							value={query}
						/>
					</label>
					<Found asked={asked} at={at} found={found} onOpen={onOpen} sectors={sectors} />
				</>
			)}
		</Sheet>
	);
}

function Found({
	found,
	at,
	asked,
	sectors,
	onOpen,
}: {
	readonly found: readonly Item[];
	readonly at: string | undefined;
	readonly asked: string;
	readonly sectors: readonly Sector[];
	readonly onOpen: (item: Item) => void;
}) {
	const close = useClose();
	const list = useRef<HTMLDivElement>(null);
	useEffect(() => {
		list.current?.querySelector('[aria-current="true"]')?.scrollIntoView({ block: "nearest" });
	}, []);
	const groups: readonly (readonly [string, readonly Item[]])[] = [
		["For you", asked === "" ? forYouIn(found, "") : []],
		["Agents", found.filter(({ kind }) => kind === "agent" || kind === "cell")],
		["Notes", found.filter((item) => item.kind === "group" || item.kind === "note")],
	];
	return (
		<div className={styles.list} ref={list}>
			{groups.map(([name, those]) =>
				those.length === 0 ? null : (
					<section key={name}>
						<h3>
							{name} <small>{those.length}</small>
						</h3>
						{those.map((item) => (
							<Entry
								isHere={item.id === at && name !== "For you"}
								item={item}
								key={item.id}
								onPress={() => close(() => onOpen(item))}
								where={asked === "" ? "" : (sectors.find(({ id }) => id === item.sector)?.name ?? "")}
							/>
						))}
					</section>
				),
			)}
			{found.length === 0 ? <p className={styles.quiet}>Nobody by that name.</p> : null}
		</div>
	);
}

const Entry = ({
	item,
	isHere,
	where,
	onPress,
}: {
	readonly item: Item;
	readonly isHere: boolean;
	readonly where: string;
	readonly onPress: () => void;
}) => {
	switch (item.kind) {
		case "agent":
			return (
				<div className={styles.entry} data-in={item.cell === undefined ? undefined : ""}>
					<Row
						end={<Sign tone={item.tone} />}
						icon={<Kuro mood={faceOf(item.tone)} />}
						isHere={isHere}
						line={
							<>
								{item.tone === "needs" || item.tone === "failed" ? (
									<b data-tone={item.tone}>{WORD[item.tone]} </b>
								) : null}
								{where === "" ? lineOf(item) : where}
							</>
						}
						name={item.name}
						onPress={onPress}
					/>
				</div>
			);
		case "cell":
			return (
				<div className={styles.entry} data-hue={item.hue}>
					<Row icon={<CellIcon />} isHere={isHere} line={item.goal} name={item.name} onPress={onPress} />
				</div>
			);
		default:
			return (
				<div
					className={styles.entry}
					data-in={item.kind === "note" && item.group ? "" : undefined}
					data-tint={item.tint ?? "none"}
				>
					<Row
						icon={item.kind === "group" ? <NotesIcon /> : <DescriptionIcon />}
						isHere={isHere}
						name={item.name}
						onPress={onPress}
						{...(item.kind === "note" ? { line: item.by } : {})}
					/>
				</div>
			);
	}
};

function Sectors({
	sectors,
	sector,
	onSector,
	onMerge,
}: {
	readonly sectors: readonly Sector[];
	readonly sector: string;
	readonly onSector: (id: string) => void;
	readonly onMerge: (id: string) => void;
}) {
	const close = useClose();
	return (
		<div className={styles.list}>
			{sectors.map(({ id, name, hue, says, git, branch, merged }) => (
				<div className={styles.entry} data-hue={hue} data-merged={merged ? "" : undefined} key={id}>
					<Row
						end={git === undefined && id === sector ? <CheckIcon /> : null}
						icon={<SectorIcon />}
						isHere={id === sector}
						line={
							<>
								{says}
								{branch === undefined || merged ? null : (
									<>
										<br />
										<code>{branch}</code>
										{git === undefined ? "" : ` · ${git}`}
									</>
								)}
							</>
						}
						name={name}
						onPress={() => close(() => onSector(id))}
					/>
					{git === undefined ? null : (
						<button className={styles.tag} onClick={() => close(() => onMerge(id))} type="button">
							Merge…
						</button>
					)}
				</div>
			))}
			<Row
				icon={<AddIcon />}
				line="Another grid of this project, with a branch of its own if you like"
				name="New sector"
			/>
		</div>
	);
}

// ---- Something new

export interface Made {
	readonly name: string;
	readonly role: string;
	readonly operator: boolean;
	readonly first: string;
}
const NEW = ["Agent", "Note", "Cell", "Other"] as const;

export function NewSheet({
	taken,
	onAgent,
	onNote,
	onClose,
}: {
	readonly taken: readonly string[];
	readonly onAgent: (made: Made) => void;
	readonly onNote: (name: string) => void;
	readonly onClose: () => void;
}) {
	const [what, setWhat] = useState<(typeof NEW)[number]>("Agent");
	const [role, setRole] = useState("Builder");
	const [name, setName] = useState<string>();
	const [first, setFirst] = useState("");
	const [operator, setOperator] = useState(false);
	const [note, setNote] = useState("Note");
	const free = useMemo(() => {
		let n = 1;
		while (taken.includes(n === 1 ? role : `${role} ${n}`)) {
			n += 1;
		}
		return n === 1 ? role : `${role} ${n}`;
	}, [taken, role]);
	const called = name ?? free;
	return (
		<Sheet
			foot={
				what === "Other" || what === "Cell" ? undefined : (
					<Go
						disabled={(what === "Agent" ? called : note).trim() === ""}
						onPress={() =>
							what === "Agent"
								? onAgent({ name: called.trim(), role, operator, first: first.trim() })
								: onNote(note.trim())
						}
						words={what === "Agent" ? "Spawn agent" : "Add note"}
					/>
				)
			}
			onClose={onClose}
			parts={<Parts at={what} label="What is new" of={NEW.map((each) => [each, each] as const)} onPick={setWhat} />}
			tall={true}
			title="New"
		>
			{what === "Agent" ? (
				<div className={styles.form}>
					<div aria-label="Role" className={styles.chips} role="radiogroup">
						{ROLES.map(([each]) => (
							<button
								aria-checked={each === role}
								key={each}
								onClick={() => {
									setRole(each);
									setOperator(each === "Operator");
								}}
								role="radio"
								type="button"
							>
								{each}
							</button>
						))}
						<button type="button">
							<AddIcon />
							New role
						</button>
					</div>
					<p className={styles.quiet}>{ROLES.find(([each]) => each === role)?.[1]}.</p>
					<label className={styles.field}>
						<span>What should it start on?</span>
						<TextArea onValueChange={setFirst} placeholder="It can wait, too" rows={3} value={first} />
					</label>
					<label className={styles.field}>
						<span>Name</span>
						<Input autoComplete="off" onValueChange={setName} value={called} />
					</label>
					<Row end={<ChevronRightIcon />} line="The project's own" name="Model" />
					<Toggle
						line="It can spawn others and arrange the grid"
						name="Operator"
						on={operator}
						onTurn={setOperator}
					/>
				</div>
			) : null}
			{what === "Note" ? (
				<div className={styles.form}>
					<p className={styles.quiet}>
						What the project should remember. You and the agents write in it together.
					</p>
					<label className={styles.field}>
						<span>Name</span>
						<Input autoComplete="off" onValueChange={setNote} value={note} />
					</label>
					<Row end={<ChevronRightIcon />} line="Every agent on this grid" name="Visible to" />
				</div>
			) : null}
			{what === "Cell" ? (
				<div className={styles.form}>
					<p className={styles.quiet}>
						Agents in one card, who all reach each other and can be given a task as one. Pick who is in it:
					</p>
					<Row icon={<AgentIcon />} line="Hold a card on the map to pick more" name="Nobody picked yet" />
				</div>
			) : null}
			{what === "Other" ? (
				<div className={styles.list}>
					<Row
						end={<ChevronRightIcon />}
						icon={<ViewAgendaIcon />}
						line="A crew with its roles and uplinks, all at once"
						name="From a protocol"
					/>
					<Row
						end={<ChevronRightIcon />}
						icon={<LayersIcon />}
						line="A session or a document of this project"
						name="Something already here"
					/>
					<Row
						end={<ChevronRightIcon />}
						icon={<SectorIcon />}
						line="A branch in a folder of its own"
						name="Sector"
					/>
				</div>
			) : null}
		</Sheet>
	);
}
/** What a sheet is there for: one button over its whole width. */
const Go = ({
	words,
	disabled = false,
	onPress,
}: {
	readonly words: string;
	readonly disabled?: boolean;
	readonly onPress: () => void;
}) => {
	const close = useClose();
	return (
		<Button className={styles.go} disabled={disabled} hierarchy="primary" onClick={() => close(onPress)}>
			{words}
		</Button>
	);
};

// ---- Everything else

/** So far inside its map what one sees is framed. */
const EDGE = 10;
/** The sector as a map: a press goes there. */
function Map({
	stage,
	items,
	onGo,
}: {
	readonly stage: Stage;
	readonly items: readonly Item[];
	readonly onGo: (camera: Camera) => void;
}) {
	const close = useClose();
	const boxes = [...stage.boxes];
	const x = Math.min(...boxes.map(([, box]) => box.x)) - 60;
	const y = Math.min(...boxes.map(([, box]) => box.y)) - 60;
	const w = Math.max(...boxes.map(([, box]) => box.x + box.w)) + 60 - x;
	const h = Math.max(...boxes.map(([, box]) => box.y + box.h)) + 60 - y;
	const { camera, size } = stage;
	/** What one sees, as far as it is on this: a whole frame, never two lines of one that stands out. */
	const from = { x: Math.max(camera.x, x + EDGE), y: Math.max(camera.y, y + EDGE) };
	const to = {
		x: Math.min(camera.x + size.w / camera.z, x + w - EDGE),
		y: Math.min(camera.y + size.h / camera.z, y + h - EDGE),
	};
	return (
		<button
			aria-label="Go somewhere on the map"
			className={styles.map}
			onClick={(event) => {
				const svg = event.currentTarget.querySelector("svg");
				const at = svg && new DOMPoint(event.clientX, event.clientY).matrixTransform(svg.getScreenCTM()?.inverse());
				if (at) {
					close(() => onGo({ x: at.x - size.w / 2 / camera.z, y: at.y - size.h / 2 / camera.z, z: camera.z }));
				}
			}}
			type="button"
		>
			<svg aria-hidden="true" preserveAspectRatio="xMidYMid meet" viewBox={`${x} ${y} ${w} ${h}`}>
				{boxes.map(([id, box]) => {
					const item = items.find((each) => each.id === id);
					return (
						<rect
							data-kind={item?.kind}
							data-tone={item?.kind === "agent" ? item.tone : undefined}
							height={box.h}
							key={id}
							rx={24}
							width={box.w}
							x={box.x}
							y={box.y}
						/>
					);
				})}
				<rect
					className={styles.mapView}
					height={Math.max(0, to.y - from.y)}
					rx={36}
					width={Math.max(0, to.x - from.x)}
					x={from.x}
					y={from.y}
				/>
			</svg>
		</button>
	);
}

export function MoreSheet({
	stage,
	items,
	onGo,
	onShow,
	onPick,
	onHear,
	onClose,
}: {
	readonly stage: Stage;
	readonly items: readonly Item[];
	readonly onGo: (camera: Camera) => void;
	readonly onShow: (sheet: "settings" | "activity" | "running") => void;
	readonly onPick: () => void;
	/** Says for a moment that something isn't in the trial. */
	readonly onHear: (words: string) => void;
	readonly onClose: () => void;
}) {
	const running = items.filter((item) => item.kind === "agent" && item.tone === "working").length;
	return (
		<Sheet onClose={onClose} title="The grid">
			{stage.boxes.size === 0 ? null : <Map items={items} onGo={onGo} stage={stage} />}
			<MoreRows onGo={onGo} onHear={onHear} onPick={onPick} onShow={onShow} running={running} stage={stage} />
		</Sheet>
	);
}
const MoreRows = ({
	stage,
	running,
	onGo,
	onShow,
	onPick,
	onHear,
}: {
	readonly stage: Stage;
	readonly running: number;
	readonly onGo: (camera: Camera) => void;
	readonly onShow: (sheet: "settings" | "activity" | "running") => void;
	readonly onPick: () => void;
	readonly onHear: (words: string) => void;
}) => {
	const close = useClose();
	return (
		<>
			{stage.boxes.size === 0 ? null : (
				<div className={styles.two}>
					<Button hierarchy="secondary" onClick={() => close(() => onGo(stage.all))}>
						All of it
					</Button>
					<Button
						hierarchy="secondary"
						iconStart={<AutoAwesomeIcon />}
						onClick={() => close(() => onHear("Tidied up. Undo"))}
					>
						Tidy up
					</Button>
				</div>
			)}
			<div className={styles.list}>
				<Row
					end={<ChevronRightIcon />}
					icon={<FreezeIcon />}
					line="Hold what they send each other, or end every run"
					name={`${running} running, 1 in the background`}
					onPress={() => close(() => onShow("running"))}
				/>
				<Row
					end={<ChevronRightIcon />}
					icon={<MonitoringIcon />}
					line="Tasks between the agents, and what went by"
					name="Activity"
					onPress={() => close(() => onShow("activity"))}
				/>
				<Row
					end={<ChevronRightIcon />}
					icon={<LayersIcon />}
					line="To link, group, move or write to them at once"
					name="Pick several"
					onPress={() => close(onPick)}
				/>
				<Row end={<ChevronRightIcon />} icon={<HistoryIcon />} line="2 on, the next at 07:00" name="Daemons" />
				<Row
					end={<ChevronRightIcon />}
					icon={<SettingsIcon />}
					line="This grid, roles, protocols, look"
					name="Settings"
					onPress={() => close(() => onShow("settings"))}
				/>
			</div>
			<p className={styles.quiet}>
				This trial notes sizes, when the keyboard comes and how smoothly it moves, on the Mac it comes from. Nothing
				you write goes anywhere.
			</p>
		</>
	);
};

// ---- What one can do with a card, held or opened

interface OfCard {
	readonly item: Item;
	readonly isInside: boolean;
	readonly onOpen: () => void;
	readonly onShow: (sheet: "plan" | "file") => void;
	readonly onPick: () => void;
	readonly onUngroup: () => void;
}
export function CardSheet({ onClose, ...card }: OfCard & { readonly onClose: () => void }) {
	const { item } = card;
	return (
		<Sheet
			head={
				<div className={styles.who}>
					{item.kind === "agent" ? <Kuro mood={faceOf(item.tone)} /> : <DescriptionIcon />}
					<span>
						<strong>{item.name}</strong>
						<small>
							{item.kind === "agent"
								? `${item.role} · ${item.model} · ${item.cost}`
								: item.kind === "note"
									? `Written in by ${item.by}`
									: item.kind === "cell"
										? item.goal
										: "A group of notes"}
						</small>
					</span>
				</div>
			}
			onClose={onClose}
			title={item.name}
		>
			<CardRows {...card} />
		</Sheet>
	);
}
const CardRows = ({ item, isInside, onOpen, onShow, onPick, onUngroup }: OfCard) => {
	const close = useClose();
	const isAgent = item.kind === "agent";
	return (
		<div className={styles.list}>
			{isInside ? null : (
				<Row icon={isAgent ? <AgentIcon /> : <DescriptionIcon />} name="Open" onPress={() => close(onOpen)} />
			)}
			{isAgent && item.plan !== undefined ? (
				<Row
					end={
						<span className={styles.few}>
							{item.plan.done} of {item.plan.steps.length}
						</span>
					}
					icon={<ViewAgendaIcon />}
					line={item.plan.steps[item.plan.done]}
					name="Plan"
					onPress={() => close(() => onShow("plan"))}
				/>
			) : null}
			{isAgent ? (
				<>
					<Row
						end={<span className={styles.few}>4</span>}
						icon={<FolderIcon />}
						line="src/clock.ts and three more"
						name="Files it changed"
						onPress={() => close(() => onShow("file"))}
					/>
					<Row
						end={<span className={styles.few}>{item.behind === undefined ? "None" : "1"}</span>}
						icon={<TerminalIcon />}
						name="In the background"
						{...(item.behind === undefined ? {} : { line: item.behind })}
					/>
				</>
			) : null}
			{isInside ? null : (
				<Row
					icon={<LayersIcon />}
					line="Then tap others, to link, group or move them"
					name="Pick"
					onPress={() => close(onPick)}
				/>
			)}
			<Row icon={<EditIcon />} name={isAgent ? "Role and name…" : "Rename…"} />
			<Row
				icon={<LanIcon />}
				line={isAgent ? "With whom it exchanges tasks" : "Who sees it"}
				name={isAgent ? "Uplinks…" : "Visible to…"}
			/>
			<Row icon={<SectorIcon />} name="Move to another sector…" />
			{item.kind === "group" ? (
				<Row
					icon={<NotesIcon />}
					line="Each note on a card of its own"
					name="Ungroup"
					onPress={() => close(onUngroup)}
				/>
			) : null}
			{isAgent && item.tone === "working" ? (
				<Row ends={true} icon={<StopCircleIcon />} name={`Stop ${item.name}…`} />
			) : null}
			<Row
				ends={true}
				icon={isAgent ? <DeleteIcon /> : <CloseIcon />}
				name={isAgent ? `Remove ${item.name}…` : "Take it off the grid…"}
			/>
		</div>
	);
};

export function PlanSheet({ agent, onClose }: { readonly agent: Agent; readonly onClose: () => void }) {
	const { plan, name, now, job, behind } = agent;
	return (
		<Sheet onClose={onClose} title={`${name}'s plan`}>
			<div className={styles.form}>
				<p className={styles.quiet}>{job}</p>
				{plan === undefined ? null : (
					<>
						<StepsBar done={plan.done} of={plan.steps.length} />
						<ol className={styles.steps}>
							{plan.steps.map((step, at) => (
								<li data-step={at < plan.done ? "done" : at === plan.done ? "next" : "later"} key={step}>
									<i>{at < plan.done ? <CheckIcon /> : null}</i>
									<span>
										{step}
										{at === plan.done ? <small>{now}, for 2 minutes</small> : null}
									</span>
								</li>
							))}
						</ol>
					</>
				)}
				{behind === undefined ? null : <p className={styles.quiet}>In the background: {behind}</p>}
			</div>
		</Sheet>
	);
}

/** Everything that runs, and the ways to hold or to end it. */
export function RunningSheet({ agents, onClose }: { readonly agents: readonly Agent[]; readonly onClose: () => void }) {
	const [also, setAlso] = useState(true);
	return (
		<Sheet
			foot={
				<div className={styles.half}>
					<Button hierarchy="secondary" iconStart={<FreezeIcon />}>
						Freeze
					</Button>
					<Button hierarchy="secondary" iconStart={<StopCircleIcon />} semantic="negative">
						Kill switch
					</Button>
				</div>
			}
			onClose={onClose}
			title={`${agents.length} running`}
		>
			<div className={styles.list}>
				{agents.map((agent) => (
					<Row
						end={<Sign tone={agent.tone} />}
						icon={<Kuro mood={faceOf(agent.tone)} />}
						key={agent.id}
						line={agent.now}
						name={agent.name}
					/>
				))}
				<Toggle
					line="The tests on all phone sizes"
					name="What runs in the background too"
					on={also}
					onTurn={setAlso}
				/>
			</div>
			<p className={styles.quiet}>
				<b>Freeze</b> lets them finish, and holds what they send each other. Nothing is lost. The <b>kill switch</b>{" "}
				ends every run now.
			</p>
		</Sheet>
	);
}

const WENT = [
	["Find why boats of yesterday show after midnight", "Mira to Tomas", "16m", true],
	["A test that fails first, on both sides of midnight", "Mira to Okoro", "16m", true],
	["Look at the live times of tonight", "Mira to Vesper", "9m", true],
	["Which signs does the help page need?", "Pia to Lune", "22:20", false],
] as const;
export const ActivitySheet = ({ onClose }: { readonly onClose: () => void }) => (
	<Sheet onClose={onClose} title="Activity">
		<div className={styles.list}>
			{[true, false].map((isOpen) => (
				<section key={String(isOpen)}>
					<h3>{isOpen ? "Under way" : "Earlier"}</h3>
					{WENT.filter(([, , , open]) => open === isOpen).map(([title, who, when]) => (
						<Row
							end={<span className={styles.few}>{when}</span>}
							icon={<Sign tone={isOpen ? "working" : "answered"} />}
							key={title}
							line={who}
							name={title}
						/>
					))}
				</section>
			))}
		</div>
	</Sheet>
);

/** A sector's work into the project's branch: what comes of it first, then one button. */
export function MergeSheet({
	sector,
	onDone,
	onClose,
}: {
	readonly sector: Sector;
	readonly onDone: (words: string) => void;
	readonly onClose: () => void;
}) {
	const [closes, setCloses] = useState(true);
	const [one, setOne] = useState(false);
	return (
		<Sheet
			foot={
				<Go
					onPress={() => onDone(`${sector.name} is merged. This is a trial, so nothing was`)}
					words={`Merge into main${closes ? ", and close" : ""}`}
				/>
			}
			onClose={onClose}
			title={`Merge ${sector.name}`}
		>
			<div className={styles.form}>
				<p className={styles.quiet}>
					<code className={styles.code}>{sector.branch}</code> goes into <code className={styles.code}>main</code>{" "}
					on this machine. Nothing is pushed.
				</p>
				<p className={styles.facts}>
					<b>3</b> commits <b data-more="">+214</b> <b data-less="">−61</b> no conflicts
				</p>
				<Toggle
					line={closes ? "Sol and Wren go to Pi's Archive, and its folder goes" : "It stays as it is"}
					name="Close the sector after"
					on={closes}
					onTurn={setCloses}
				/>
				<Toggle name="As a single commit" on={one} onTurn={setOne} />
				<p className={styles.quiet}>There is no undo here: git can take a merge back.</p>
			</div>
		</Sheet>
	);
}

/** A file over everything, as wide as the screen. */
export const FileSheet = ({ onClose }: { readonly onClose: () => void }) => (
	<Sheet onClose={onClose} tall={true} title="src/clock.ts">
		<pre className={styles.file}>{`import { dayIn } from "./time.ts";
import type { Day, Harbour } from "./shapes.ts";

// The day as the harbour's own clock says it. Every
// page asks this, so that none does it a second way.
export function today(harbour: Harbour): Day {
	return dayIn(harbour.timeZone, Date.now());
}

/** How long until a boat goes, in minutes. */
export function until(boat: Boat, now = Date.now()) {
	return Math.round((boat.goesAt - now) / 60_000);
}
`}</pre>
	</Sheet>
);

// ---- Settings

const PARTS = [
	["grid", "This grid", "What agents may do without asking you", LanIcon],
	["roles", "Roles", "7 here, 3 of your own", AgentIcon],
	["protocols", "Protocols", "Crews to put on a grid at once", ViewAgendaIcon],
	["prompt", "System prompt", "What every agent here is told", TerminalIcon],
	["look", "Look", "Theme and letters, on this phone", ThemeIcon],
] as const;
type Part = (typeof PARTS)[number][0];

export function SettingsSheet({
	look,
	onLook,
	onClose,
}: {
	readonly look: Look;
	readonly onLook: (look: Partial<Look>) => void;
	readonly onClose: () => void;
}) {
	const [part, setPart] = useState<Part>();
	const name = PARTS.find(([id]) => id === part)?.[1];
	return (
		<Sheet
			head={
				name === undefined ? undefined : (
					<button className={styles.sheetBack} onClick={() => setPart(undefined)} type="button">
						<ArrowBackIcon />
						{name}
					</button>
				)
			}
			onClose={onClose}
			tall={true}
			title={name ?? "Settings"}
		>
			{part === undefined ? (
				<div className={styles.list}>
					{PARTS.map(([id, called, line, Icon]) => (
						<Row
							end={<ChevronRightIcon />}
							icon={<Icon />}
							key={id}
							line={line}
							name={called}
							onPress={() => setPart(id)}
						/>
					))}
				</div>
			) : null}
			{part === "grid" ? <Guardrails /> : null}
			{part === "roles" ? <Pairs of={ROLES} words="Each is for this project, or for every project." /> : null}
			{part === "protocols" ? <Pairs of={PROTOCOLS} words="For every project: each grid offers them." /> : null}
			{part === "prompt" ? (
				<div className={styles.form}>
					<p className={styles.quiet}>For every agent on this grid, and no other grid.</p>
					<TextArea defaultValue="The harbour's own words come first: boat, pier, late, cancelled." rows={8} />
				</div>
			) : null}
			{part === "look" ? <LookPart look={look} onLook={onLook} /> : null}
		</Sheet>
	);
}
const Pairs = ({ of, words }: { readonly of: readonly (readonly [string, string])[]; readonly words: string }) => (
	<div className={styles.list}>
		<p className={styles.quiet}>{words}</p>
		{of.map(([name, line]) => (
			<Row end={<ChevronRightIcon />} key={name} line={line} name={name} />
		))}
		<Row icon={<AddIcon />} name="New" />
	</div>
);
const RAILS = [
	["Operators may spawn agents", "Off: they can ask you to", true],
	["Operators may merge sectors", "Off: only you can", false],
	["Agents may push", "With your git sign-in", false],
	["Agents may edit global notes", "Off: they read them", false],
	["Frozen", "Holds what agents send each other", false],
] as const;
function Guardrails() {
	const [on, setOn] = useState<ReadonlySet<string>>(new Set(RAILS.filter(([, , is]) => is).map(([name]) => name)));
	return (
		<div className={styles.list}>
			<p className={styles.quiet}>What agents may do without asking you.</p>
			{RAILS.map(([name, line]) => (
				<Toggle
					key={name}
					line={line}
					name={name}
					on={on.has(name)}
					onTurn={(is) => setOn(new Set(is ? [...on, name] : [...on].filter((each) => each !== name)))}
				/>
			))}
			<Row end={<span className={styles.few}>12</span>} line="You still can add more" name="Most agents" />
			<Row
				end={<span className={styles.few}>No limit</span>}
				line="A stop for those that keep each other busy"
				name="Most messages an hour"
			/>
			<Row ends={true} icon={<DeleteIcon />} name="Delete this grid…" />
		</div>
	);
}
const LETTERS = [
	["100", "A"],
	["115", "A"],
	["135", "A"],
	["200", "A"],
] as const;
const LookPart = ({ look, onLook }: { readonly look: Look; readonly onLook: (look: Partial<Look>) => void }) => (
	<div className={styles.form}>
		<div aria-label="Theme" className={styles.themes} role="radiogroup">
			{[undefined, ...THEMES].map((theme: Theme | undefined) => (
				<button
					aria-checked={look.theme === theme?.id}
					key={theme?.id ?? "pi"}
					onClick={() => onLook({ theme: theme?.id })}
					role="radio"
					type="button"
				>
					<i
						style={
							theme === undefined
								? undefined
								: { background: theme.grounds.ground, borderColor: theme.lines.strong }
						}
					>
						<b
							style={
								theme === undefined
									? undefined
									: { background: theme.grounds.paper, borderColor: theme.accent.letters }
							}
						/>
						<b
							style={
								theme === undefined
									? undefined
									: { background: theme.grounds.paper, borderColor: theme.operator }
							}
						/>
					</i>
					{theme?.name ?? "Pi's own"}
				</button>
			))}
		</div>
		<div className={styles.field}>
			<span>Light</span>
			<SegmentedControl.Root
				aria-label="Light"
				onValueChange={([next]) => next && onLook({ light: next as Look["light"] })}
				value={[look.light]}
			>
				<SegmentedControl.Item value="phone">As the phone</SegmentedControl.Item>
				<SegmentedControl.Item value="light">Light</SegmentedControl.Item>
				<SegmentedControl.Item value="dark">Dark</SegmentedControl.Item>
			</SegmentedControl.Root>
		</div>
		<div className={styles.field}>
			<span>Letters</span>
			<SegmentedControl.Root
				aria-label="Letters"
				className={styles.letters}
				onValueChange={([next]) => next && onLook({ letters: Number(next) })}
				value={[String(look.letters)]}
			>
				{LETTERS.map(([size, sign]) => (
					<SegmentedControl.Item aria-label={`${size} percent`} key={size} value={size}>
						<span style={{ fontSize: `${Number(size) / 7.2}px` }}>{sign}</span>
					</SegmentedControl.Item>
				))}
			</SegmentedControl.Root>
		</div>
	</div>
);

export type { Note };
