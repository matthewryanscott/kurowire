// The grid on a phone. It is a map, and a card is a place one steps into: over the map lies one line for the thumb, inside
// there is one conversation, and the names of both stand in Pi's bar.

import { IconButton } from "@earendil-works/elanor-react";
import { MoreHorizIcon } from "@earendil-works/pi-roam/v1/web";
import {
	type ReactNode,
	useEffect,
	useEffectEvent,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
	useSyncExternalStore,
} from "react";
import { Does } from "../action-icons.tsx";
import { AboveBoxProvider } from "../cards/above-box.tsx";
import type { CellView } from "../cells/cell-card.tsx";
import type { Hands } from "../grid/acts.ts";
import type { MarkStore } from "../grid/marks.tsx";
import type { Scene } from "../grid/scene.ts";
import type { Card } from "../grid/shown.ts";
import { Toasts } from "../grid/toasts.tsx";
import type { GroupView } from "../groups/group-card.tsx";
import { SectorIcon } from "../icons.tsx";
import { type Data, type Still, StillContext, useKurowire, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { NoteBodies } from "../parts/note-place.tsx";
import { MOST } from "../stores/awake.ts";
import { useCamera } from "../stores/camera.ts";
import { sure } from "../sure.ts";
import { useWriting } from "../writing.ts";
import bar from "./bar.module.css";
import { InBar, useNarrowBar } from "./bar.tsx";
import { Hints } from "./hints.tsx";
import { HeldStore, InHand, useHeld } from "./in-hand.tsx";
import { Inside } from "./inside.tsx";
import { NextOne, ThumbLine, useForYou } from "./line.tsx";
import map from "./map.module.css";
import { MapView } from "./map.tsx";
import empty from "./nobody.module.css";
import { nameIn, nameOf, orderOf, placeIn } from "./order.ts";
import { useOverFoot } from "./over-foot.ts";
import styles from "./phone.module.css";
import { Picked } from "./picked.tsx";
import { type Place, useShownBack } from "./place.ts";
import { useRiding } from "./riding.ts";

/** How long a card one wants to go into is waited for: one just made arrives with the grid's next state. */
const PATIENCE = 8000;
/** So long after the way back a tap on the bar may still be meant for that. */
const TWICE_MS = 500;

/**
 * The card one is inside of, once it is there; `name`: what it is called. One that is taken off the grid leaves one on the map:
 * `onGone` is told what it was called, if it was ever there.
 */
function useThere(at: Place, name: string | undefined, onGone: (name: string | undefined) => void): Place {
	const [last, setLast] = useState<{ readonly at: Place; readonly name: string }>();
	const isThere = name !== undefined;
	if (isThere && (last?.at !== at || last?.name !== name)) {
		setLast({ at, name });
	}
	const isGone = at !== undefined && !isThere;
	const patience = last?.at === at ? 0 : PATIENCE;
	const gone = useEffectEvent(() => onGone(last?.at === at ? last?.name : undefined));
	useEffect(() => {
		if (!isGone) {
			return;
		}
		const wait = setTimeout(gone, patience);
		return () => clearTimeout(wait);
	}, [isGone, patience]);
	return isThere ? at : undefined;
}

/** How long the map is seen beside a page that grows, and a little. */
const GROWN = 400;
/** `is`, once it has been so for that long. */
function useLate(is: boolean): boolean {
	const [isLong, setLong] = useState(false);
	useEffect(() => {
		if (!is) {
			return;
		}
		const wait = setTimeout(setLong, GROWN, true);
		return () => {
			clearTimeout(wait);
			setLong(false);
		};
	}, [is]);
	return is && isLong;
}

/** What became of card `id`, called `name`, that isn't where one was with it any more. */
function goneTo({ agents, cells, groups, pins, sectors }: Data, id: string, name: string): string {
	const there = [...agents, ...cells, ...groups, ...pins].find((each) => each.id === id);
	const sector = sectors.find((each) => each.id === there?.sector);
	return sector === undefined ? `${name} was taken off the grid` : `${name} is in ${sector.name} now`;
}

export function Phone({
	scene,
	hands,
	marks,
	still,
	at: wanted,
	isPicking,
	isCovered,
	cards,
	cells,
	groups,
	children,
}: {
	/** What stands in the sector shown. */
	readonly cards: readonly Card[];
	readonly cells: readonly CellView[];
	readonly groups: readonly GroupView[];
	readonly scene: Scene;
	readonly hands: Hands;
	readonly marks: MarkStore;
	readonly still: Still;
	/** The card one is inside of. */
	readonly at: Place;
	/** Whether a tap picks a card. */
	readonly isPicking: boolean;
	/** Whether something is open over it: a sheet. */
	readonly isCovered: boolean;
	/** What lies over the map where nobody is on it yet. */
	readonly children: ReactNode;
}) {
	const order = useMemo(() => orderOf(cards, cells, groups), [cards, cells, groups]);
	const at = useThere(wanted, nameIn(order, wanted), (called) => {
		scene.setFocused(undefined);
		// Who did it themselves is told so already, with a way to take it back.
		if (called !== undefined && scene.history.next("undo")?.on().includes(sure(wanted)) !== true) {
			scene.say(goneTo(scene.now().data, sure(wanted), called));
		}
	});
	const isNarrow = useNarrowBar();
	// Behind another page the bar is that one's.
	const isOnPage = useCamera(scene.camera, ({ size }) => size.width > 0);
	useShownBack();
	const { allow } = scene.awake;
	useLayoutEffect(() => {
		allow(MOST.phone);
		return () => allow(MOST.desk);
	}, [allow]);
	const root = useRef<HTMLDivElement>(null);
	useRiding(root);
	const [held] = useState(() => new HeldStore());
	const isLifting = useHeld(held) !== undefined;
	const isAway = useLate(at !== undefined);
	const isEmpty = order.length === 0;
	const isWriting = useWriting();
	const neighbour = order[placeIn(order, at) + 1];
	const nextName = at === undefined || neighbour === undefined ? undefined : nameOf(neighbour);
	const { forYou, next, go } = useRound(at, scene.setFocused);
	/** When one came back to the map: a second tap on the arrow falls on the name that stands in its place by then. */
	const cameBack = useRef(Number.NEGATIVE_INFINITY);
	useLayoutEffect(() => {
		if (at === undefined) {
			cameBack.current = performance.now();
		}
	}, [at]);
	const name = (
		<>
			<SectorName isMeant={() => performance.now() - cameBack.current > TWICE_MS} />
			{isEmpty ? <Everything /> : null}
		</>
	);
	const line = isPicking ? (
		<Picked onClose={() => scene.setPicking(false)} onLink={(ids) => void hands.steps.linkAll(ids)} />
	) : (
		<ThumbLine forYou={forYou} isGone={isLifting} onRound={go} />
	);
	const over = isEmpty ? <div className={empty.nobody}>{children}</div> : line;
	/** What stands at the foot, by its name: what is said for a moment stands over that. */
	const foot = [at, isPicking, next !== null].join();
	const said = { foot, hands, scene };
	return (
		<StillContext.Provider value={still}>
			<div className={styles.phone} data-picking={flag(isPicking)} ref={root}>
				<div className={map.map} data-away={flag(isAway)}>
					<MapView hands={hands} held={held} marks={marks} order={order} scene={scene} />
					{isNarrow ? (
						<div className={styles.onGround} data-gone={flag(isLifting)}>
							{name}
						</div>
					) : null}
					{at === undefined ? <Said {...said} /> : null}
					{over}
					<InHand held={held} marks={marks} scene={scene} />
				</div>
				{at === undefined && isOnPage && !isNarrow ? <InBar>{name}</InBar> : null}
				<AboveBoxProvider value={next}>
					<Inside at={at} onOpened={scene.setFocused} order={order} />
				</AboveBoxProvider>
				<NoteBodies />
				<Hints
					at={at}
					foot={foot}
					isCalm={!(isCovered || isPicking || isWriting)}
					isEmpty={isEmpty}
					next={nextName}
					scene={scene}
				/>
				{at === undefined ? null : <Said {...said} />}
			</div>
		</StillContext.Provider>
	);
}

/** What the grid says for a moment. */
function Said({ scene, hands, foot }: { readonly scene: Scene; readonly hands: Hands; readonly foot: string }) {
	const { history, toasts } = scene;
	const said = useRef<HTMLDivElement>(null);
	const isOn = useSyncExternalStore(toasts.subscribe, () => toasts.toasts.length > 0);
	useOverFoot(said, isOn, foot);
	return (
		<div className={styles.said} data-kurowire-said="" ref={said}>
			<Toasts history={history} isOne={true} onUndo={(step) => void hands.steps.undo(step)} store={toasts} />
		</div>
	);
}

/**
 * Going round among those who have something for one: from the thumb's line to the first of them, and from one that is done to
 * the next. It ends on the map.
 */
function useRound(at: Place, onOpen: (id: string) => void) {
	const forYou = useForYou();
	/** Whom one has been to. */
	const [round, setRound] = useState<ReadonlySet<string>>();
	const [last, setLast] = useState(at);
	if (last !== at) {
		setLast(at);
		if (at === undefined) {
			setRound(undefined);
		}
	}
	const go = (id: string) => {
		setRound(new Set([...(round ?? []), id]));
		onOpen(id);
	};
	// Who asks something waits for that first.
	const isAsked = forYou.some(({ agent, tone }) => agent.id === at && tone === "needs");
	const other = isAsked ? undefined : forYou.find(({ agent }) => agent.id !== at && round?.has(agent.id) === false);
	const next = other === undefined ? null : <NextOne {...other} onNext={() => go(other.agent.id)} />;
	return { forYou, next, go };
}

/** Where nobody is yet there is no line for the thumb: the box one begins with is in its place. */
function Everything() {
	const { acts } = useStill();
	return (
		<IconButton
			aria-label="Everything else"
			className={bar.button}
			data-kurowire-about=""
			onClick={() => acts.open({ kind: "more" })}
		>
			<MoreHorizIcon />
		</IconButton>
	);
}

/** Which sector the map shows, and the way to the others; and that the grid is frozen, for as long as it is. */
function SectorName({ isMeant }: { readonly isMeant: () => boolean }) {
	const { acts, data, sector } = useKurowire();
	const here = data.sectors.find(({ id }) => id === sector);
	return (
		<button
			className={bar.sector}
			data-hue={here?.hue}
			data-kurowire-sector-name=""
			data-kurowire-solid=""
			onClick={() => (isMeant() ? acts.open({ kind: "where", part: "sectors" }) : undefined)}
			type="button"
		>
			<SectorIcon />
			<span className={bar.sectorWords}>
				<span>{here?.name}</span>
				{data.settings.frozen ? (
					<small data-kurowire-frozen="">
						<Does.Freeze />
						Frozen
					</small>
				) : null}
			</span>
			<i />
		</button>
	);
}
