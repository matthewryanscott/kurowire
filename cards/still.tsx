// An agent's card while the agent doesn't run: the end of its conversation as still text, and the field to write to it. It
// is drawn with the parts Pi draws a conversation with, and holds nothing of the session's own process: what stands here the
// server keeps (`ends/`). So a look starts nobody. What only Pi's own conversation can do has that come first.

import { epochOf, type SessionId } from "@earendil-works/pi-roam/v1";
import { useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { TranscriptColumn, useMarkRead } from "@earendil-works/pi-roam/v1/web/transcript";
import {
	type FocusEvent,
	type MouseEvent,
	memo,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { useEnd } from "../ends/held.ts";
import type { End, Row } from "../ends/shape.ts";
import { useTakenOver } from "../glance/ended.ts";
import type { Past } from "../glimpses.ts";
import { useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { usePhone } from "../phone/form.ts";
import { QuestionDock } from "../questions/dock.tsx";
import { useStatus } from "../stores/statuses.ts";
import { AboveBox } from "./above-box.tsx";
import cards from "./cards.module.css";
import { Gone, writeAt } from "./conversation.tsx";
import { onwardFrom } from "./onward.ts";
import { Asked, RowView } from "./rows.tsx";
import styles from "./still.module.css";
import { Field } from "./still-field.tsx";

/** Of an agent that said nothing yet. */
const NONE: Past = { job: "", startedAt: 0, endedAt: 0, using: [], tokens: 0, cost: 0 };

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
	const { end, last, state, may } = useEnd(id, status, true);
	const main = useMainConversation(id);
	const talk = useRef<HTMLDivElement>(null);
	const isPointed = usePointed(talk);
	const [sent, setSent] = useState<readonly string[]>([]);
	const onSent = useCallback((text: string) => setSent((all) => [...all, text]), []);
	useTakenOver(id, end, status);
	useEffect(() => {
		if (state === "lost") {
			onLost();
		}
	}, [state, onLost]);
	const onClick = ({ currentTarget, target }: MouseEvent<HTMLElement>) => {
		const goOn = onwardFrom(currentTarget, target as Element);
		if (goOn !== undefined) {
			void awake.ask(id).then(goOn);
		}
	};
	const isPhone = usePhone();
	const onFocus = ({ target }: FocusEvent) => {
		const field = target.closest("[data-composer-field]");
		// There its keyboard is on its way up, and one box in the place of another could send it down again: so the agent
		// wakes with what is sent (`still-field.tsx`).
		if (isPhone) {
			return;
		}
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
			{last === undefined && state !== "new" && sent.length === 0 ? (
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
					end={last}
					id={id}
					isOlder={end === undefined && state !== "new"}
					sent={sent}
				/>
			)}
			<QuestionDock id={id} />
			<AboveBox />
			{may && main.kind === "ready" ? (
				<Field id={id} isPointed={isPointed} main={main.main} onSent={onSent} past={last?.past ?? NONE} />
			) : null}
		</div>
	);
});

/** Whether the card `within` is on was pointed at, or had the keys, since it came: its last row shows only then. */
function usePointed(within: RefObject<HTMLElement | null>): boolean {
	const [isPointed, setPointed] = useState(false);
	useEffect(() => {
		const card = within.current?.closest("[data-kurowire-card]");
		const over = new AbortController();
		const onPoint = () => {
			setPointed(true);
			over.abort();
		};
		for (const what of ["pointerenter", "focusin"]) {
			card?.addEventListener(what, onPoint, { signal: over.signal });
		}
		return () => over.abort();
	}, [within]);
	return isPointed;
}

/** What was said; `sent`: by the person here, just now. `isOlder`: the agent was told something since, which isn't in it. */
function Rows({
	id,
	end,
	isOlder,
	sent,
	answeredAt,
}: {
	readonly id: SessionId;
	readonly end: End | undefined;
	readonly isOlder: boolean;
	readonly sent: readonly string[];
	readonly answeredAt: number;
}) {
	const { awake } = useStill();
	const last = useRef<HTMLDivElement>(null);
	useSeen(last, id, end === undefined ? 0 : answeredAt);
	const many = sent.length;
	useLayoutEffect(() => {
		if (many > 0) {
			last.current?.scrollIntoView({ block: "end", behavior: "instant" });
		}
	}, [many]);
	const rows = end?.rows ?? [];
	return (
		<div className={styles.list}>
			<div
				className={styles.scroller}
				data-before={flag(end?.before === true)}
				data-kurowire-still=""
				data-older={flag(isOlder)}
			>
				<TranscriptColumn>
					<div className={styles.rows} data-kurowire-rows="">
						<div className={styles.row}>
							<Edge before={end?.before === true} onMore={() => void awake.ask(id)} />
						</div>
						{rows.map((row, at) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: they are told all at once, and never change in between.
							<div className={styles.row} data-alone={isAlone(rows, at) ? "" : undefined} key={at}>
								<RowView row={row} />
							</div>
						))}
						{sent.map((text, at) => (
							// biome-ignore lint/suspicious/noArrayIndexKey: one after the other, and none goes.
							<div className={styles.row} key={at}>
								<Asked text={text} />
							</div>
						))}
						<div data-kurowire-last="" ref={last} />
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
