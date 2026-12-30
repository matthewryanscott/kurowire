// Kurowire on the phone, as a trial to hold in the hand: the map, a card one steps into, its neighbours, and sheets.

import { IconButton } from "@earendil-works/elanor-react";
import {
	memo,
	type PointerEvent,
	type ReactNode,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { SectorIcon } from "../../../icons.tsx";
import { Kuro, KuroWaiting } from "../../../kuro.tsx";
import { asked } from "./asked.ts";
import { enter } from "./back.ts";
import { Card, lineOf, said, sizeOf, WORD } from "./cards.tsx";
import { type Inside, Pages, useGrowing, usePinchOut } from "./inside.tsx";
import { Check, isCheck } from "./check.tsx";
import { Hints } from "./hints.tsx";
import { firstLook, wear } from "./look.ts";
import { note, noteDevice } from "./measure.ts";
import { AgentPage, Box, CellPage, type Does, GroupPage, NotePage } from "./pages.tsx";
import styles from "./phone.module.css";
import {
	AddIcon,
	ArrowBackIcon,
	CloseIcon,
	ComputerIcon,
	DockToRightIcon,
	ForumIcon,
	KeyboardArrowDownIcon,
	LayersIcon,
	LinkIcon,
	MenuIcon,
	MoreHorizIcon,
	MoreVertIcon,
} from "./pi.ts";
import { drawnKeyboard, room, useKeyboard } from "./room.ts";
import {
	ActivitySheet,
	CardSheet,
	FileSheet,
	GoSheet,
	type Made,
	MergeSheet,
	MoreSheet,
	NewSheet,
	PlanSheet,
	RunningSheet,
	SettingsSheet,
} from "./sheets.tsx";
import { type Camera, type Joining, Stage } from "./stage.ts";
import {
	type Agent,
	forYouIn,
	type Group,
	ITEMS,
	type Item,
	inOrder,
	LINKS,
	type Note,
	type Box as Place,
	PROTOCOLS,
	type Row,
	SECTORS,
} from "./world.ts";

type SheetName =
	| "here"
	| "sectors"
	| "new"
	| "more"
	| "card"
	| "about"
	| "plan"
	| "file"
	| "settings"
	| "activity"
	| "running"
	| "merge";

/** As inside Radius's page: the bar at the top is its own, with no room for a name in it (`useSharedPhoneBar` of Pi's). */
const isShared = asked.has("shared");
const EMPTY: readonly Item[] = [];
const membersOf = (items: readonly Item[], { id, kind }: Item): readonly Item[] => {
	if (kind === "cell") {
		return items.filter((each) => each.kind === "agent" && each.cell === id);
	}
	return kind === "group" ? items.filter((each) => each.kind === "note" && each.group === id) : EMPTY;
};

/** What comes of laying `one` on `other`, in the words the desk has for it. */
function joiningOf(one: Item | undefined, other: Item | undefined): Joining | undefined {
	if (one?.kind === "note" && other?.kind === "note") {
		return { words: `Group with ${other.name}` };
	}
	if (one?.kind === "note" && other?.kind === "group") {
		return { words: `Put into ${other.name}` };
	}
	if (other?.kind !== "cell" || one === undefined || one.kind === "cell") {
		return undefined;
	}
	return one.kind === "agent" && !one.operator
		? { words: `Join ${other.name}` }
		: { words: one.kind === "agent" ? `Lead ${other.name}` : `Give to ${other.name}`, stays: true };
}
/** `items` with `ids` in group `group`, after all that are in it. */
const putInto = (items: readonly Item[], ids: readonly string[], group: string): readonly Item[] => {
	const coming = ids.flatMap((id) => items.find((each) => each.id === id) ?? []) as readonly Note[];
	const rest = items.filter(({ id }) => !ids.includes(id));
	const last = rest.findLastIndex((each) => each.kind === "note" && each.group === group);
	return rest.toSpliced(last === -1 ? rest.length : last + 1, 0, ...coming.map((note) => ({ ...note, group })));
};
/** A note on a card of its own. */
const alone = ({ group: _, ...note }: Note, box: Place): Note => ({ ...note, box });
interface Said {
	readonly words: string;
	readonly undo?: () => void;
}

/** The ground, the links and the cards in sight. It renders for what comes in sight, never for a move. */
const MapView = memo(function MapViewView({
	stage,
	items,
	picks,
	letters,
	links,
	onOpen,
	onMenu,
	onPlace,
	onJoin,
}: {
	readonly stage: Stage;
	readonly links: typeof LINKS;
	/** How much larger than usual the letters are. */
	readonly letters: number;
	readonly items: readonly Item[];
	/** Those one has picked, while one picks. */
	readonly picks: ReadonlySet<string> | undefined;
	readonly onOpen: (id: string) => void;
	readonly onMenu: (id: string | undefined, at: { readonly x: number; readonly y: number }) => void;
	readonly onPlace: (id: string, box: Place) => void;
	readonly onJoin: (id: string, over: string) => void;
}) {
	const [{ near, filled, z }, setShown] = useState<{
		readonly near: readonly string[];
		readonly filled: ReadonlySet<string>;
		readonly z: number;
	}>({ near: [], filled: new Set(), z: 0.26 });
	const element = useRef<HTMLDivElement>(null);
	const world = useRef<HTMLDivElement>(null);
	const ground = useRef<HTMLDivElement>(null);
	const words = useRef<HTMLOutputElement>(null);
	const told = useRef({ onOpen, onMenu, onPlace, onJoin, items });
	useLayoutEffect(() => {
		told.current = { onOpen, onMenu, onPlace, onJoin, items };
	});
	useLayoutEffect(
		() =>
			element.current && world.current && ground.current && words.current
				? stage.attach([element.current, world.current, ground.current, words.current], {
						joins: (id, over) => {
							const [one, other] = [id, over].map((which) => told.current.items.find((each) => each.id === which));
							return joiningOf(one, other);
						},
						join: (id, over) => told.current.onJoin(id, over),
						open: (id) => told.current.onOpen(id),
						menu: (id, at) => told.current.onMenu(id, at),
						place: (id, box) => told.current.onPlace(id, box),
						shows: (now, some, size) => setShown({ near: now, filled: some, z: size }),
					})
				: undefined,
		[stage],
	);
	/** The same one for good: a card isn't drawn anew because another one changed. */
	const openCard = useCallback((id: string) => told.current.onOpen(id), []);
	const byId = useMemo(() => new Map(items.map((item) => [item.id, item])), [items]);
	/** Who is in what, the same list for as long as nobody changes: else a cell would be drawn anew with each move. */
	const within = useMemo(
		() =>
			new Map(
				items
					.filter(({ kind }) => kind === "cell" || kind === "group")
					.map((item) => [item.id, membersOf(items, item)]),
			),
		[items],
	);
	const cards = near.flatMap((id) => byId.get(id) ?? []);
	return (
		<div aria-label="The grid" className={styles.stage} ref={element} role="application">
			<div className={styles.ground} ref={ground} />
			<div className={styles.world} ref={world}>
				<Links byId={byId} links={links} shown={near} />
				{cards.map((item) => (
					<Card
						isFilled={filled.has(item.id)}
						size={sizeOf(item.box, z, letters)}
						isPicked={picks?.has(item.id) === true}
						item={item}
						key={item.id}
						members={within.get(item.id) ?? EMPTY}
						onOpen={openCard}
					/>
				))}
			</div>
			<output className={styles.joins} ref={words} />
		</div>
	);
});

const Links = memo(function LinksView({
	byId,
	links,
	shown,
}: {
	readonly links: typeof LINKS;
	readonly byId: ReadonlyMap<string, Item>;
	readonly shown: readonly string[];
}) {
	const middle = (id: string) => {
		const box = byId.get(id)?.box;
		return box === undefined || !byId.has(id) ? undefined : { x: box.x + box.w / 2, y: box.y + box.h / 2 };
	};
	return (
		<svg aria-hidden="true" className={styles.links}>
			{links.map(([a, b, isBusy]) => {
				const [from, to] = [middle(a), middle(b)];
				return from === undefined || to === undefined || !(shown.includes(a) || shown.includes(b)) ? null : (
					<path
						d={`M${from.x} ${from.y}H${(from.x + to.x) / 2}V${to.y}H${to.x}`}
						data-busy={isBusy ? "" : undefined}
						key={`${a}${b}`}
					/>
				);
			})}
		</svg>
	);
});

/** Pi's own bar at the top, with what Kurowire puts in it: there is never a second one below. */
function Bar({
	children,
	name,
	onPi,
	ref,
}: {
	readonly children: ReactNode;
	readonly name: string;
	readonly onPi: () => void;
	readonly ref: React.Ref<HTMLElement>;
}) {
	return (
		<header aria-label={name} className={styles.bar} ref={ref}>
			<IconButton aria-label="Pi's sidebar" className={styles.pis} onClick={onPi}>
				<MenuIcon />
			</IconButton>
			{children}
			<button aria-label="Your account in Pi" className={styles.me} onClick={onPi} type="button">
				<span>G</span>
			</button>
		</header>
	);
}

/** From here on Pi shows its desktop form; a phone that is turned is as wide. */
const DESKTOP = "(width >= 48rem)";
/** What the others take of Radius's bar, and what a name and its two buttons need there at the least, with the usual letters. */
const TAKEN = 196;
const NEEDED = 160;
const useMedia = (query: string) =>
	useSyncExternalStore(
		useCallback(
			(told: () => void) => {
				const asks = matchMedia(query);
				asks.addEventListener("change", told);
				return () => asks.removeEventListener("change", told);
			},
			[query],
		),
		() => matchMedia(query).matches,
	);
const hearSize = (told: () => void) => {
	addEventListener("resize", told);
	return () => removeEventListener("resize", told);
};
/** What Pi has around us then: its sidebar, and a bar that is one row with ours, without a place for a name. */
const Turned = () => (
	<>
		<aside aria-label="Pi's sidebar" className={styles.sidebar}>
			<span>New</span>
			<span>Search</span>
			<span>Shop</span>
			<span data-in="">Kurowire</span>
			<span>Archive</span>
		</aside>
		<div className={styles.rowBar}>Ghost</div>
	</>
);

/**
 * The bar inside Radius's page, as it is there: Pi's sidebar, Radius's switch between machines, then what is free, which is
 * ours, Pi's menu and Radius itself.
 */
const SharedBar = ({
	children,
	name,
	onPi,
	ref,
}: {
	readonly children: ReactNode;
	readonly name: string;
	readonly onPi: () => void;
	readonly ref: React.Ref<HTMLElement>;
}) => (
	<header aria-label={name} className={styles.bar} data-shared="" ref={ref}>
		<IconButton aria-label="Pi's sidebar" className={styles.pis} onClick={onPi}>
			<DockToRightIcon />
		</IconButton>
		<button aria-label="Which machine" className={styles.machine} onClick={onPi} type="button">
			<b />
			<ComputerIcon />
			<KeyboardArrowDownIcon />
		</button>
		<span className={styles.free}>{children}</span>
		<IconButton aria-label="Pi's menu" className={styles.pis} onClick={onPi}>
			<MenuIcon />
		</IconButton>
		<button aria-label="Radius" className={styles.radius} onClick={onPi} type="button">
			<i />
			<i />
			<i />
			<i />
		</button>
	</header>
);

/** A name and how it does, as the bar shows it. */
const Title = ({ item }: { readonly item: Item | undefined }) => {
	if (item === undefined) {
		return null;
	}
	const isAgent = item.kind === "agent";
	return (
		<>
			<strong>
				<span>{item.name}</span>
			</strong>
			<small data-tone={isAgent ? item.tone : undefined}>
				{isAgent
					? item.tone === "waiting" || item.tone === "failed"
						? lineOf(item)
						: `${WORD[item.tone]} · ${item.role}`
					: null}
				{item.kind === "cell" ? "A cell" : null}
				{item.kind === "note" ? "A note" : null}
				{item.kind === "group" ? "A group of notes" : null}
			</small>
		</>
	);
};

const answerTo = (text: string): string =>
	`You wrote: *${text.replaceAll("*", "").slice(0, 120)}*\n\nThis is a trial, so nobody works on it. In the real grid the answer would come here, word by word, while you scroll or go on writing.`;

function App() {
	const [items, setItems] = useState(ITEMS);
	const [links, setLinks] = useState(LINKS);
	const [sector, setSector] = useState(asked.get("sector") ?? "core");
	const [at, setAt] = useState<string>();
	/** The sheets that are open; one that is on its way down stays until it is there. */
	const [sheets, setSheets] = useState<readonly SheetName[]>([]);
	const setSheet = useCallback(
		(name: SheetName) => setSheets((all) => [...all.filter((each) => each !== name), name]),
		[],
	);
	const [held, setHeld] = useState<string>();
	const [merges, setMerges] = useState<string>();
	const [heldAt, setHeldAt] = useState<{ readonly x: number; readonly y: number }>();
	const [picks, setPicks] = useState<ReadonlySet<string>>();
	const [inGroup, setInGroup] = useState<string>();
	const [toast, setToast] = useState<Said>();
	const [look, setLook] = useState(firstLook);
	const [stage] = useState(() => {
		const one = new Stage();
		// For who takes its picture (`pictures.ts`).
		Object.assign(globalThis, { stage: one });
		return one;
	});
	const root = useRef<HTMLDivElement>(null);
	const bar = useRef<HTMLElement>(null);
	const layer = useRef<HTMLDivElement>(null);
	const content = useRef<HTMLDivElement>(null);
	const pages = useRef<Inside>(null);
	const leave = useRef<() => void>(undefined);
	const leaveNote = useRef<() => void>(undefined);
	const keyboard = useKeyboard();
	const isTurned = useMedia(DESKTOP);
	const width = useSyncExternalStore(hearSize, () => innerWidth);
	/** Whether a name has a line of ours: where the bar at the top has no place for one. */
	const isOurs = isTurned || (isShared && width - TAKEN < (NEEDED * look.letters) / 100);
	const { grow, shrink, pull, letGo } = useGrowing(layer, content);

	const order = useMemo(() => inOrder(items, sector), [items, sector]);
	const here = SECTORS.find(({ id }) => id === sector) ?? SECTORS[0];
	const index = order.findIndex(({ id }) => id === at);
	const item = order[index];
	const forYou = useMemo(() => forYouIn(items, sector), [items, sector]);
	/** Whom one has been to while one goes from one to the next who has something: then the next one is offered as soon as this one is done. */
	const [round, setRound] = useState<ReadonlySet<string>>();
	const cards = useMemo(() => order.filter((each) => !(each.kind === "agent" && each.cell !== undefined)), [order]);

	useLayoutEffect(() => wear(look), [look]);
	useLayoutEffect(() => (root.current === null ? undefined : room.attach(root.current)), []);
	useEffect(() => noteDevice(), []);

	/** Where a card is seen from the map: one in a cell is seen as that. */
	const cardOf = useCallback(
		(id: string) => {
			const one = items.find((each) => each.id === id);
			return one?.kind === "agent" && one.cell !== undefined ? one.cell : id;
		},
		[items],
	);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the cards of a sector are laid out as it is shown; one that is moved is moved by the map itself.
	useLayoutEffect(() => {
		stage.fill(cards.map(({ id, box }) => [id, box]));
		const first =
			forYou.find((each) => each.sector === sector) ??
			cards.find((each) => each.kind === "agent" && each.operator) ??
			cards[0];
		if (first !== undefined) {
			stage.begin(cardOf(first.id));
		}
	}, [stage, sector]);

	const say = useCallback((words: string, undo?: () => void) => setToast({ words, ...(undo && { undo }) }), []);
	useEffect(() => {
		// An answer one has looked at isn't new any more.
		const wait =
			at === undefined
				? undefined
				: setTimeout(
						() =>
							setItems((all) =>
								all.map((each) =>
									each.id === at && each.kind === "agent" && each.tone === "answered"
										? { ...each, tone: "idle", job: each.now }
										: each,
								),
							),
						1200,
					);
		return () => clearTimeout(wait);
	}, [at]);
	useEffect(() => {
		// What can be taken back stays until one has seen what came of it.
		const ms = toast === undefined ? 0 : (toast.undo ? 5000 : 1800) + toast.words.length * 45;
		const wait = toast === undefined ? undefined : setTimeout(() => setToast(undefined), ms);
		return () => clearTimeout(wait);
	}, [toast]);

	const isClosing = useRef(false);
	/** On the way back the bar is the map's already. */
	const [isLeaving, setLeaving] = useState(false);
	const closed = useCallback(() => {
		isClosing.current = false;
		setLeaving(false);
		setRound(undefined);
		setAt(undefined);
		setInGroup(undefined);
	}, []);
	const latest = useRef(at);
	latest.current = at;
	const goBack = useCallback(
		(isSeen: boolean) => {
			(document.activeElement as HTMLElement | null)?.blur();
			const from = latest.current;
			if (from === undefined || isClosing.current) {
				return;
			}
			isClosing.current = true;
			setLeaving(true);
			stage.bring(cardOf(from));
			if (isSeen) {
				closed();
			} else {
				shrink(stage.rect(cardOf(from)), closed);
			}
		},
		[stage, shrink, closed, cardOf],
	);
	const picking = useRef(picks);
	picking.current = picks;
	const open = useCallback(
		(id: string) => {
			if (picking.current !== undefined) {
				const next = new Set(picking.current);
				if (!next.delete(id)) {
					next.add(id);
				}
				setPicks(next);
				return;
			}
			if (latest.current !== undefined) {
				const to = order.findIndex((each) => each.id === id);
				if (to !== -1) {
					pages.current?.go(to);
				}
				return;
			}
			const from = stage.rect(cardOf(id));
			note("open", { id });
			flushSync(() => setAt(id));
			grow(from);
			leave.current = enter(goBack);
		},
		[order, stage, grow, goBack, cardOf],
	);
	/** Opens a note of the group one is in; without one, the list again. */
	const openInGroup = (id: string | undefined) => {
		if (id === undefined) {
			leaveNote.current?.();
			setInGroup(undefined);
		} else {
			setInGroup(id);
			leaveNote.current = enter(() => setInGroup(undefined));
		}
	};
	const back = () => {
		if (inGroup !== undefined) {
			openInGroup(undefined);
			return;
		}
		leave.current?.();
		goBack(false);
	};
	usePinchOut(layer, item !== undefined, back);
	/** Opens `to` wherever it is. */
	const goTo = (to: Item) => {
		if (to.sector !== sector) {
			leave.current?.();
			latest.current = undefined;
			flushSync(() => {
				setAt(undefined);
				setSector(to.sector);
			});
		}
		if (to.kind === "note" && to.group !== undefined) {
			open(to.group);
			openInGroup(to.id);
		} else {
			open(to.id);
		}
	};

	const change = (id: string, some: (item: Item) => Item) =>
		setItems((all) => all.map((each) => (each.id === id ? some(each) : each)));
	const tell = (id: string, row: Row, more: Partial<Agent> = {}) =>
		change(id, (one) => (one.kind === "agent" ? { ...one, talk: [...one.talk, row], ...more } : one));
	const does: Does = {
		write: (id, text) => {
			tell(id, { by: "you", text, at: clock() }, { tone: "working", now: "Thinking" });
			setTimeout(
				() =>
					tell(
						id,
						{ by: "agent", text: answerTo(text), at: clock() },
						{
							tone: latest.current === id ? "idle" : "answered",
							now: "An answer you haven't seen",
							job: "Answered just now",
						},
					),
				2200,
			);
		},
		answer: (id, picks) => {
			change(id, (one) => {
				if (one.kind !== "agent" || one.asks === undefined) {
					return one;
				}
				const { asks, ...rest } = one;
				const text =
					picks === undefined
						? "Skipped: decide for yourself"
						: asks.questions.map(({ question }, n) => `${question}\n${picks[n] || "No answer"}`).join("\n\n");
				return {
					...rest,
					tone: "working",
					now: "Goes on with your answer",
					talk: [...one.talk, { by: "you", text, at: clock() }],
				};
			});
			setTimeout(
				() =>
					tell(
						id,
						{
							by: "agent",
							text: "Thank you, that is enough to go on. I draw the other signs the same way.",
							at: clock(),
						},
						{ tone: "idle", job: "Draws the other signs" },
					),
				2600,
			);
		},
		edit: (id, text) => change(id, (one) => (one.kind === "note" ? { ...one, text, by: "you, just now" } : one)),
		open: (id) => {
			setRound((was) => was && new Set([...was, id]));
			const to = items.find((each) => each.id === id);
			if (to?.sector === sector) {
				open(id);
			} else if (to !== undefined) {
				goTo(to);
			}
		},
		sheet: (name) => (name === "steps" ? say("The steps come as a sheet of their own") : setSheet(name)),
	};
	/** Where something new finds room: where one held the ground, else below what is in the middle of the screen. */
	const spot = (w: number, h: number, near?: { readonly x: number; readonly y: number }): Place => {
		const { camera, size, boxes } = stage;
		const at = near ?? heldAt ?? { x: camera.x + size.w / 2 / camera.z, y: camera.y + size.h / 2 / camera.z };
		const x = Math.round((at.x - w / 2) / 20) * 20;
		let y = Math.round((at.y - h / 2) / 20) * 20;
		const hits = () =>
			[...boxes.values()].some(
				(box) => box.x < x + w + 40 && box.x + box.w + 40 > x && box.y < y + h + 40 && box.y + box.h + 40 > y,
			);
		while (hits()) {
			y += 60;
		}
		return { x, y, w, h };
	};
	const put = (made: Item) => {
		stage.boxes.set(made.id, made.box);
		flushSync(() => {
			setAt(undefined);
			setItems((all) => [...all, made]);
		});
		stage.glide(stage.at(made.id, stage.camera.z));
		setTimeout(() => open(made.id), 360);
	};
	const makeAgent = ({ name, role, operator, first }: Made) => {
		const id = `new${Date.now()}`;
		put({
			kind: "agent",
			id,
			name,
			role,
			operator,
			sector,
			box: spot(420, 520),
			tone: first === "" ? "idle" : "working",
			now: first === "" ? "Ready" : "Reads the project",
			job: first === "" ? "No task yet" : first,
			model: "The project's own",
			cost: "$0.00",
			talk: first === "" ? [] : [{ by: "you", text: first, at: clock() }],
		});
		if (first !== "") {
			setTimeout(() => tell(id, { by: "agent", text: answerTo(first), at: clock() }, { tone: "idle" }), 3000);
		}
	};
	const makeNote = (name: string) =>
		put({
			kind: "note",
			id: `new${Date.now()}`,
			name,
			sector,
			box: spot(340, 300),
			text: `# ${name}\n\n`,
			by: "you, just now",
		});

	const onIndex = useCallback(
		(to: number) =>
			flushSync(() => {
				setInGroup(undefined);
				setAt(order[to]?.id);
			}),
		[order],
	);
	const onMenu = useCallback(
		(id: string | undefined, at: { readonly x: number; readonly y: number }) => {
			setHeld(id);
			setHeldAt(id === undefined ? at : undefined);
			setSheet(id === undefined ? "new" : "card");
		},
		[setSheet],
	);
	const onPlace = useCallback(
		(id: string, box: Place) => setItems((all) => all.map((each) => (each.id === id ? { ...each, box } : each))),
		[],
	);

	/** Notes on one card, where the first of them stood. */
	const group = (ids: readonly string[], words: string) => {
		const notes = ids.flatMap((id) => items.find((each) => each.id === id) ?? []) as readonly Note[];
		const [first] = notes;
		if (first === undefined) {
			return;
		}
		const { tint } = first;
		const made: Group = {
			kind: "group",
			id: `new${Date.now()}`,
			name: `${first.name} and more`,
			sector,
			box: first.box,
			...(tint !== undefined && notes.every((each) => each.tint === tint) ? { tint } : {}),
		};
		flushSync(() => {
			setItems((all) => [...putInto(all, ids, made.id), made]);
			stage.change(ids, [[made.id, made.box]]);
		});
		stage.settles(made.id);
		say(words, () => {
			setItems((all) =>
				all
					.filter(({ id }) => id !== made.id)
					.map((each) => {
						const was = notes.find(({ id }) => id === each.id);
						return each.kind === "note" && was !== undefined ? alone(each, was.box) : each;
					}),
			);
			stage.change([made.id], notes.map(({ id, box }) => [id, box]));
		});
	};
	/** Each note of a group on a card of its own: the first where that stood. */
	const ungroup = (from: Item) => {
		const boxes: (readonly [string, Place])[] = [];
		stage.change([from.id], []);
		for (const [n, { id }] of membersOf(items, from).entries()) {
			const { x, y } = from.box;
			const box = n === 0 ? { ...from.box, w: 340, h: 300 } : spot(340, 300, { x: x + 170, y: y + 150 });
			stage.change([], [[id, box]]);
			boxes.push([id, box]);
		}
		const to = new Map(boxes);
		setItems((all) =>
			all
				.filter(({ id }) => id !== from.id)
				.map((each) => {
					const box = to.get(each.id);
					return each.kind === "note" && box !== undefined ? alone(each, box) : each;
				}),
		);
		say(`${from.name} is ungrouped`);
	};
	const onJoin = (id: string, over: string) => {
		const [one, other] = [id, over].map((which) => items.find((each) => each.id === which));
		if (one === undefined || other === undefined) {
			return;
		}
		if (one.kind === "note" && other.kind === "note") {
			group([over, id], `${one.name} grouped with ${other.name}`);
			return;
		}
		if (joiningOf(one, other)?.stays) {
			const isKnown = links.some((link) => link.includes(id) && link.includes(over));
			const before = links;
			setLinks(isKnown ? links : [...links, [id, over, false]]);
			say(one.kind === "agent" ? `${one.name} leads ${other.name}` : `All of ${other.name} reads ${one.name} now`, () =>
				setLinks(before),
			);
			return;
		}
		const { box } = one;
		flushSync(() => {
			setItems((all) =>
				one.kind === "note"
					? putInto(all, [id], over)
					: all.map((each) => (each.id === id && each.kind === "agent" ? { ...each, cell: over } : each)),
			);
			stage.change([id], []);
		});
		stage.settles(over);
		say(one.kind === "note" ? `${one.name} put into ${other.name}` : `${one.name} joined ${other.name}`, () => {
			setItems((all) => all.map((each) => (each.id === id ? one : each)));
			stage.change([], [[id, box]]);
		});
	};

	// The name, pulled down, brings the map back.
	const pulls = useRef<{ y: number; t: number; by: number } | undefined>(undefined);
	/** Whether the press that ends was a pull: the click after it is none. */
	const wasPull = useRef(false);
	const onPull = {
		onPointerDown: (event: PointerEvent) => {
			pulls.current = { y: event.clientY, t: event.timeStamp, by: 0 };
			wasPull.current = false;
		},
		onPointerMove: (event: PointerEvent) => {
			if (pulls.current !== undefined) {
				pulls.current.by = event.clientY - pulls.current.y;
				if (pulls.current.by > 8) {
					if (!wasPull.current && event.isTrusted) {
						event.currentTarget.setPointerCapture(event.pointerId);
					}
					wasPull.current = true;
					pull(pulls.current.by);
				}
			}
		},
		onPointerUp: (event: PointerEvent) => {
			const going = pulls.current;
			pulls.current = undefined;
			if (going === undefined || going.by <= 8) {
				return;
			}
			if (letGo(going.by, going.by / Math.max(1, event.timeStamp - going.t))) {
				back();
			}
		},
		onPointerCancel: () => {
			pulls.current = undefined;
			letGo(0, 0);
		},
	};

	const taken = useMemo(() => items.map(({ name }) => name), [items]);
	const shown = held === undefined ? undefined : items.find(({ id }) => id === held);
	const has = (name: SheetName) => sheets.includes(name);
	const closes = (name: SheetName) => () => setSheets((all) => all.filter((each) => each !== name));
	const other = round && forYou.find(({ id }) => id !== at && !round.has(id));
	const onPi = () => say("That one is Pi's own, and stays");
	const TheBar = isShared ? SharedBar : Bar;
	/** On the map: which sector this is. */
	const where = (
		<button
			className={styles.sectorName}
			data-hue={here?.hue}
			data-solid=""
			onClick={() => setSheet("sectors")}
			type="button"
		>
			<SectorIcon />
			<span>{here?.name}</span>
			<i />
		</button>
	);
	/** Inside: the way back, whom one is with, and what one can do with them. */
	const head =
		item === undefined ? null : (
			<>
				<IconButton aria-label="Back to the map" className={styles.back} onClick={back}>
					<ArrowBackIcon />
				</IconButton>
				<button
					className={styles.title}
					onClick={() => (wasPull.current ? undefined : setSheet("here"))}
					type="button"
					{...onPull}
				>
					<span data-place="-1">
						<Title item={order[index - 1]} />
					</span>
					<span data-place="0">
						<Title item={item} />
					</span>
					<span data-place="1">
						<Title item={order[index + 1]} />
					</span>
				</button>
				<IconButton
					aria-label={`What one can do with ${item.name}`}
					className={styles.pis}
					onClick={() => {
						setHeld(item.id);
						setSheet("about");
					}}
				>
					<MoreVertIcon />
				</IconButton>
			</>
		);
	return (
		<div
			className={styles.app}
			data-inside={item === undefined ? undefined : ""}
			data-kurowire-look=""
			data-framed={parent === window ? undefined : ""}
			data-turned={isTurned ? "" : undefined}
			ref={root}
		>
			{isTurned ? <Turned /> : null}
			{isTurned ? null : (
				<TheBar
					name={item === undefined ? (here?.name ?? "") : said(item, membersOf(items, item))}
					onPi={onPi}
					ref={isOurs ? null : bar}
				>
					{isOurs ? null : item === undefined || isLeaving ? where : head}
				</TheBar>
			)}
			<main className={styles.main}>
				<div className={styles.behind} inert={item !== undefined}>
					<MapView
						items={items}
						letters={look.letters / 100}
						links={links}
						onJoin={onJoin}
						onMenu={onMenu}
						onOpen={open}
						onPlace={onPlace}
						picks={picks}
						stage={stage}
					/>
					{isOurs ? where : null}
					{cards.length === 0 ? (
						<Welcome
							name={here?.name ?? ""}
							onStart={(first) => makeAgent({ name: "Operator", role: "Operator", operator: true, first })}
						/>
					) : null}
					{picks !== undefined && item === undefined ? (
						<Picked
							count={picks.size}
							onClose={() => setPicks(undefined)}
							onDo={say}
							{...(picks.size > 1 && [...picks].every((id) => items.find((each) => each.id === id)?.kind === "note")
								? {
										onGroup: () => {
											setPicks(undefined);
											group([...picks], `${picks.size} notes are a group now`);
										},
									}
								: {})}
						/>
					) : null}
					{cards.length === 0 || picks !== undefined ? null : (
						<div className={styles.thumb}>
							{forYou.length === 0 ? null : (
								<button
									className={styles.forYou}
									data-solid=""
									onClick={() => {
										if (forYou[0]) {
											setRound(new Set([forYou[0].id]));
											goTo(forYou[0]);
										}
									}}
									type="button"
								>
									<Kuro mood="calls" />
									{forYou.length} for you
								</button>
							)}
							<span className={styles.tools2} data-solid="">
								<button aria-label="Everything else" onClick={() => setSheet("more")} type="button">
									<MoreHorizIcon />
								</button>
								<button aria-label="Something new" data-new="" onClick={() => setSheet("new")} type="button">
									<AddIcon />
								</button>
							</span>
						</div>
					)}
				</div>
				{item === undefined ? null : (
					<div className={styles.layer} data-kurowire-large="" ref={layer}>
						<div className={styles.content} ref={content}>
							{isOurs ? (
								<header
									aria-label={said(item, membersOf(items, item))}
									className={styles.bar}
									data-ours=""
									ref={bar}
								>
									{head}
								</header>
							) : null}
							<Pages
								bar={bar}
								index={index}
								items={order}
								onIndex={onIndex}
								page={(each, isHere) => {
									const members = membersOf(items, each);
									switch (each.kind) {
										case "agent":
											return <AgentPage agent={each} does={does} isHere={isHere} next={other} />;
										case "cell":
											return <CellPage cell={each} does={does} members={members} />;
										case "note":
											return <NotePage does={does} note={each} />;
										default:
											return (
												<GroupPage
													does={does}
													group={each}
													notes={members as readonly Note[]}
													onOpen={openInGroup}
													open={isHere ? inGroup : undefined}
												/>
											);
									}
								}}
								ref={pages}
							/>
						</div>
					</div>
				)}
				{isCheck ? <Check onBegin={() => open("tomas")} /> : null}
				<Hints
					here={item}
					inside={pages}
					isCalm={!isCheck && sheets.length === 0 && picks === undefined && toast === undefined && keyboard === 0 && !isLeaving}
					next={item === undefined ? undefined : order[index + 1]}
					stage={stage}
				/>
			</main>
			{toast === undefined ? null : (
				<output className={styles.toast} data-inside={item === undefined ? undefined : ""} key={toast.words}>
					{toast.words}
					{toast.undo === undefined ? null : (
						<button
							onClick={() => {
								toast.undo?.();
								setToast(undefined);
							}}
							type="button"
						>
							Undo
						</button>
					)}
				</output>
			)}
			{(["here", "sectors"] as const).map((name) =>
				has(name) && here ? (
					<GoSheet
						at={at}
						begins={name}
						items={items}
						key={name}
						onClose={closes(name)}
						onMerge={(id) => {
							setMerges(id);
							setSheet("merge");
						}}
						onOpen={goTo}
						onSector={(id) => {
							leave.current?.();
							setAt(undefined);
							setSector(id);
						}}
						sector={here}
						sectors={SECTORS}
					/>
				) : null,
			)}
			{has("new") ? (
				<NewSheet
					onAgent={makeAgent}
					onClose={() => {
						setHeldAt(undefined);
						closes("new")();
					}}
					onNote={makeNote}
					taken={taken}
				/>
			) : null}
			{has("more") ? (
				<MoreSheet
					items={items.filter((each) => each.sector === sector)}
					onClose={closes("more")}
					onGo={(camera: Camera) => stage.glide(camera)}
					onHear={say}
					onPick={() => setPicks(new Set())}
					onShow={setSheet}
					stage={stage}
				/>
			) : null}
			{(["card", "about"] as const).map((name) =>
				has(name) && shown ? (
					<CardSheet
						isInside={name === "about"}
						item={shown}
						key={name}
						onClose={closes(name)}
						onOpen={() => open(shown.id)}
						onPick={() => setPicks(new Set([shown.id]))}
						onShow={setSheet}
						onUngroup={() => {
							if (item !== undefined) {
								back();
							}
							ungroup(shown);
						}}
					/>
				) : null,
			)}
			{has("plan") && (item ?? shown)?.kind === "agent" ? (
				<PlanSheet agent={(item ?? shown) as Agent} onClose={closes("plan")} />
			) : null}
			{has("file") ? <FileSheet onClose={closes("file")} /> : null}
			{has("activity") ? <ActivitySheet onClose={closes("activity")} /> : null}
			{has("running") ? (
				<RunningSheet
					agents={
						items.filter(
							(each) => each.sector === sector && each.kind === "agent" && each.tone === "working",
						) as readonly Agent[]
					}
					onClose={closes("running")}
				/>
			) : null}
			{has("merge") ? (
				<MergeSheet
					onClose={closes("merge")}
					onDone={say}
					sector={SECTORS.find(({ id }) => id === merges) ?? (SECTORS[1] as (typeof SECTORS)[number])}
				/>
			) : null}
			{has("settings") ? (
				<SettingsSheet
					look={look}
					onClose={closes("settings")}
					onLook={(some) => setLook((was) => ({ ...was, ...some }))}
				/>
			) : null}
			{drawnKeyboard > 0 && keyboard > 0 ? <Keyboard height={drawnKeyboard} /> : null}
		</div>
	);
}
/** While one picks: how many, and what can be done with all of them. */
const Picked = ({
	count,
	onDo,
	onGroup,
	onClose,
}: {
	/** Where they are notes. */
	readonly onGroup?: () => void;
	readonly count: number;
	readonly onDo: (words: string) => void;
	readonly onClose: () => void;
}) => (
	<div className={styles.picked} data-solid="">
		<button aria-label="Stop picking" onClick={onClose} type="button">
			<CloseIcon />
		</button>
		<strong>{count === 0 ? "Tap cards to pick them" : `${count} picked`}</strong>
		{count === 0
			? null
			: (
					[
						["Write to them", <ForumIcon key="w" />],
						["Uplink them", <LinkIcon key="l" />],
						["Group them", <LayersIcon key="g" />],
						["Everything else", <MoreHorizIcon key="m" />],
					] as const
				).map(([name, icon]) => (
					<button
						aria-label={name}
						key={name}
						onClick={() => (name === "Group them" && onGroup ? onGroup() : onDo(`${name}: not in the trial`))}
						type="button"
					>
						{icon}
					</button>
				))}
	</div>
);
const clock = () => new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hour12: false });

/** An empty sector: what one wants to have done, said in the same place as anywhere else. */
function Welcome({ name, onStart }: { readonly name: string; readonly onStart: (first: string) => void }) {
	return (
		<section className={styles.welcome} data-solid="">
			<div>
				<KuroWaiting />
				<h1>What should be done in {name}?</h1>
				<p>
					Write to an operator, an agent that can bring others. What is changed here touches nothing of yours until
					you merge it.
				</p>
			</div>
			<div className={styles.starts}>
				{PROTOCOLS.map(([each, line]) => (
					<button key={each} onClick={() => onStart(`Set up ${each}: ${line.toLowerCase()}`)} type="button">
						<b>{each}</b>
						<small>{line}</small>
					</button>
				))}
			</div>
			<div className={styles.dock} data-rides="">
				<Box id={`start${name}`} onSend={onStart} placeholder="Read this project, and say what comes first" />
			</div>
		</section>
	);
}

/** A keyboard as a phone has it, for pictures. */
const Keyboard = ({ height }: { readonly height: number }) => (
	<div aria-hidden="true" className={styles.keys} style={{ height }}>
		{["qwertyuiop", "asdfghjkl", "zxcvbnm"].map((line) => (
			<p key={line}>
				{[...line].map((key) => (
					<b key={key}>{key}</b>
				))}
			</p>
		))}
		<p>
			<b data-wide="">123</b>
			<b data-space="">space</b>
			<b data-wide="">return</b>
		</p>
	</div>
);

createRoot(document.getElementById("root") as HTMLElement).render(<App />);
