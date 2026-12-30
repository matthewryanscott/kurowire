// An agent's card while nobody is with its conversation: the last rows of that as still text, and the field to write to it.
// It is drawn with the parts Pi draws a conversation with. Of an agent at rest it holds nothing of the session's own process:
// what stands here the server keeps (`ends/`), so a look starts nobody. One at work tells its rows anew once a second, and
// a press has them come word by word. What only Pi's own conversation can do has that come first.

import { epochOf, type SessionId } from "@earendil-works/pi-roam/v1";
import type { ConversationKey } from "@earendil-works/pi-roam/v1/harness";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { SessionSideProvider, TranscriptColumn, useMarkRead } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	createContext,
	type FocusEvent,
	type MouseEvent,
	memo,
	type ReactNode,
	type RefObject,
	useCallback,
	useContext,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import { useEnd, useSoFar } from "../ends/held.ts";
import { endOfRows, type Row, type SoFar } from "../ends/shape.ts";
import { useGlimpse } from "../glance/ended.ts";
import { Step } from "../glance/step.tsx";
import { useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { QuestionDock } from "../questions/dock.tsx";
import { backTo, useSide } from "../shown/side.ts";
import { type Status, useStatus } from "../stores/statuses.ts";
import { AboveBox } from "./above-box.tsx";
import cards from "./cards.module.css";
import { Gone, writeAt } from "./conversation.tsx";
import { onwardFrom } from "./onward.ts";
import { Asked, RowView } from "./rows.tsx";
import { useStays } from "./stays.ts";
import styles from "./still.module.css";
import { Field } from "./still-field.tsx";

/** Whether only as much of it is drawn as fills a phone's screen: it is there at once then, and all of it a moment later. */
export const BrieflyContext = createContext(false);
/** So many letters do. */
const SCREEN = 1600;

/** Some rows of a conversation, and what waits there for its agent. */
type Kept = Pick<SoFar, "rows" | "before"> & Partial<Pick<SoFar, "waits">>;

/**
 * The rows that stand on agent `id`'s card: those of what it does now, else the end of what it did. What stood there stays
 * until there is something newer. `isOlder`: something was said since that isn't in them.
 */
export function useKept(id: SessionId, status: Status) {
	const { end, last, state, ...may } = useEnd(id, status, true);
	const soFar = useSoFar(id, status);
	const [stood, setStood] = useState<Kept>();
	const next = soFar ?? (status.runs || end === undefined ? stood : undefined);
	if (next !== stood) {
		setStood(next);
	}
	const now: Kept | undefined = status.runs ? (soFar ?? undefined) : end;
	return {
		kept: now ?? stood ?? last,
		isOlder: now === undefined && state !== "new",
		isNew: state === "new",
		isLost: status.runs ? soFar === null : state === "lost",
		...may,
	};
}

/** The end of agent `id`'s conversation; `children`: what stands there while that isn't known. */
export const StillConversation = memo(function StillConversationView({
	id,
	onLost,
	children,
}: {
	readonly id: SessionId;
	/** Called where it can't be had: only the conversation itself is left then. */
	readonly onLost: () => void;
	readonly children: ReactNode;
}) {
	const { acts, awake, statuses } = useStill();
	const status = useStatus(statuses, id);
	const { runs } = status;
	const { kept, isOlder, isNew, isLost, may, mayStop } = useKept(id, status);
	const { cost, tokens } = useGlimpse(id);
	const main = useMainConversation(id);
	const talk = useRef<HTMLDivElement>(null);
	const isPointed = usePointed(talk);
	const [sent, setSent] = useState<readonly string[]>([]);
	const onSent = useCallback((text: string) => setSent((all) => [...all, text]), []);
	useEffect(() => {
		if (isLost) {
			onLost();
		}
	}, [isLost, onLost]);
	/** What a question says to look at first opens over the grid, asleep or not. */
	const pressed = useRef<ReturnType<typeof backTo>>(undefined);
	const side = useSide(acts, id, (status.main ?? "") as ConversationKey, pressed);
	const onClick = ({ currentTarget, target }: MouseEvent<HTMLElement>) => {
		const button = (target as Element).closest("button");
		pressed.current = button === null ? undefined : backTo(button);
		const goOn = onwardFrom(currentTarget, target as Element);
		if (goOn !== undefined) {
			void awake.ask(id).then(goOn);
		} else if (runs && (target as Element).closest(DOCK) === null) {
			// One reads along with it then: its words come as it writes them.
			void awake.ask(id);
		}
	};
	const onFocus = ({ target }: FocusEvent) => {
		const field = target.closest("[data-composer-field]");
		// Each takes the focus as it is drawn, and has given it back a moment later (`grid/focus.ts`).
		requestAnimationFrame(() => {
			if (field?.contains(document.activeElement) === true) {
				void awake.ask(id);
			}
		});
	};
	if (main.kind !== "ready" && main.kind !== "loading") {
		return <Gone />;
	}
	return (
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: the field in it is what takes the keys.
		// biome-ignore lint/a11y/noStaticElementInteractions: the field in it is what takes the keys.
		<div className={cards.talk} onClickCapture={onClick} onFocusCapture={onFocus} onMouseDown={writeAt} ref={talk}>
			{kept === undefined && !isNew && sent.length === 0 ? (
				<div
					className={styles.unsaid}
					data-kurowire-unsaid=""
					onPointerDown={(event) => acts.grab({ kind: "move", id }, event)}
				>
					{children}
				</div>
			) : (
				<Rows
					answeredAt={status.answeredAt}
					id={id}
					isOlder={isOlder}
					kept={kept}
					main={status.main ?? ""}
					runs={runs}
					sent={sent}
				/>
			)}
			<SessionSideProvider value={side}>
				<QuestionDock id={id} />
			</SessionSideProvider>
			<AboveBox />
			{may && main.kind === "ready" ? (
				<Field
					cost={cost}
					id={id}
					isPointed={isPointed}
					main={main.main}
					onSent={onSent}
					stops={runs && mayStop}
					tokens={tokens}
				/>
			) : null}
		</div>
	);
});

/** Where its questions stand: a press there answers one. */
const DOCK = "[data-kurowire-dock]";

/** Whether the card `within` is on was pointed at, or had the keys, since it came: its last row shows only then. */
function usePointed(within: RefObject<HTMLElement | null>): boolean {
	const [isPointed, setPointed] = useState(false);
	useEffect(() => {
		const card = within.current?.closest("[data-kurowire-card]");
		const over = new AbortController();
		const onPoint = (event: Event) => {
			// Nothing may come under a finger: Safari takes its tap for pointing then, and what it is on is never pressed.
			if (!(event instanceof PointerEvent && event.pointerType === "touch")) {
				setPointed(true);
				over.abort();
			}
		};
		for (const what of ["pointerenter", "focusin"]) {
			card?.addEventListener(what, onPoint, { signal: over.signal });
		}
		return () => over.abort();
	}, [within]);
	return isPointed;
}

/** When what row `row` says began; 0: how it ended has no time. */
const sinceOf = (row: Row): number => {
	if ("at" in row) {
		return row.at;
	}
	return row.kind === "did" ? row.from : 0;
};
/** A name for each of `rows` that it keeps while others come after it, or go before it. */
function keysOf(rows: readonly Row[]): readonly string[] {
	const seen = new Map<string, number>();
	return rows.map((row) => {
		const name = `${row.kind} ${sinceOf(row)}`;
		const times = seen.get(name) ?? 0;
		seen.set(name, times + 1);
		return `${name} ${times}`;
	});
}

/** What was said; `sent`: by the person here, just now. `isOlder`: the agent was told something since, which isn't in it. */
function Rows({
	id,
	main,
	kept,
	isOlder,
	sent,
	runs,
	answeredAt,
}: {
	readonly id: SessionId;
	readonly main: string;
	readonly kept: Kept | undefined;
	readonly isOlder: boolean;
	readonly sent: readonly string[];
	/** Whether the agent works: what it does just now stands at the end. */
	readonly runs: boolean;
	readonly answeredAt: number;
}) {
	const { awake } = useStill();
	const last = useRef<HTMLDivElement>(null);
	const scroller = useStays();
	useSeen(last, id, kept === undefined ? 0 : answeredAt);
	const many = sent.length;
	useLayoutEffect(() => {
		if (many > 0) {
			last.current?.scrollIntoView({ block: "end", behavior: "instant" });
		}
	}, [many]);
	const { rows: all = [], before = false, waits = [] } = kept ?? {};
	const isBrief = useContext(BrieflyContext);
	const rows = useMemo(() => (isBrief ? endOfRows(all, SCREEN) : all), [all, isBrief]);
	// Each has the name it has among all of them.
	const keys = keysOf(all).slice(all.length - rows.length);
	const where = useMemo(() => ({ session: id, conversation: main }), [id, main]);
	const known = new Set([...waits, ...rows].map((one) => ("text" in one ? one.text : "")));
	return (
		<div className={styles.list}>
			<div
				className={styles.scroller}
				data-before={flag(before)}
				data-kurowire-still=""
				data-older={flag(isOlder)}
				ref={scroller}
			>
				<TranscriptColumn>
					<div className={styles.rows} data-kurowire-rows="">
						<div className={styles.row}>
							{isBrief ? null : <Edge before={before} onMore={() => void awake.ask(id)} />}
						</div>
						{rows.map((row, at) => (
							<div className={styles.row} data-alone={flag(isAlone(rows, at))} key={keys[at]}>
								<RowView at={where} grows={runs && at === rows.length - 1} row={row} />
							</div>
						))}
						{runs ? (
							<div className={styles.now}>
								<Step id={id} tone="working" />
							</div>
						) : null}
						{waits.map(({ by, text, more }, at) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: they are read in order, the first one first.
							<div className={styles.row} data-kurowire-waits="" key={at}>
								<Asked by={by} text={more ? `${text}…` : text} />
							</div>
						))}
						{waits.length === 0 ? null : <p className={styles.waits}>Not read yet</p>}
						{sent
							.filter((text) => !known.has(text.trim()))
							.map((text, at) => (
								// biome-ignore lint/suspicious/noArrayIndexKey: one after the other, and none goes.
								<div className={styles.row} key={at}>
									<Asked text={text} />
								</div>
							))}
						<div className={styles.last} data-kurowire-last="" ref={last} />
					</div>
				</TranscriptColumn>
			</div>
			<div aria-hidden="true" className={styles.fade} />
		</div>
	);
}

/** What stands before the first of them: whether there is more. */
const Edge = ({ before, onMore }: { readonly before: boolean; readonly onMore: () => void }) =>
	before ? (
		<button className={styles.edge} data-kurowire-earlier="" onClick={onMore} type="button">
			Show what was said before
		</button>
	) : (
		<p className={styles.edge}>Start of conversation</p>
	);

/** Whether an answer follows right after what was asked: Pi's has the height of the line that stood there before it came. */
const isAlone = (rows: readonly Row[], at: number): boolean =>
	rows[at]?.kind === "said" && rows[at - 1]?.kind === "asked";

/** Notes that the person saw the answer of `answeredAt` once its end is in sight, as Pi's conversation does; 0: there is none. */
function useSeen(end: RefObject<HTMLElement | null>, id: SessionId, answeredAt: number): void {
	const { statuses } = useStill();
	const { onShown } = useMarkRead(id);
	useEffect(() => {
		if (end.current === null || answeredAt === 0) {
			return;
		}
		let isIn = false;
		const look = () => {
			if (isIn && document.visibilityState === "visible") {
				onShown(epochOf(answeredAt));
				statuses.seen(id, answeredAt);
			}
		};
		// Several come together where the page is busy: the last one is how it is.
		const seen = new IntersectionObserver((all) => {
			isIn = all.at(-1)?.isIntersecting === true;
			look();
		});
		seen.observe(end.current);
		document.addEventListener("visibilitychange", look);
		return () => {
			seen.disconnect();
			document.removeEventListener("visibilitychange", look);
		};
	}, [end, id, answeredAt, statuses, onShown]);
}
