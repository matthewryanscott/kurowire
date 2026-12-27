// Where one answers: at the end of the conversation with the agent, as its last message, wherever that is shown: on a card,
// in a cell, opened large, in its session, on a phone. And in the person's Inbox in Pi.

import { IconButton } from "@earendil-works/elanor-react";
import { type SessionId, type Static, sessionOf } from "@earendil-works/pi-roam/v1";
import {
	ArrowDownwardIcon,
	ExpandLessIcon,
	ExpandMoreIcon,
	type RequestFormProps,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import { TimeAgo, useMainConversation } from "@earendil-works/pi-roam/v1/web/sessions";
import { type ComposerButtonProps, TranscriptColumn } from "@earendil-works/pi-roam/v1/web/transcript";
import { createContext, type SyntheticEvent, useContext, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QuestionIcon } from "../icons.tsx";
import { useStill } from "../kurowire.ts";
import { useCamera } from "../stores/camera.ts";
import { useNow } from "../stores/now.ts";
import { counted } from "../words.ts";
import { MatterForm } from "./form.tsx";
import { useAsked } from "./held.ts";
import type { Asked, Matter, QuestionsRequest, Reply } from "./kept.ts";
import { type End, followEnd, isAtBottom, showForm, stickFoot, useEnd, wasAtEnd } from "./place.ts";
import styles from "./questions.module.css";

const NOBODY: readonly string[] = [];

/** Whether a conversation has its questions put at its end by whoever shows it: its composer leaves it then (`AtEnd`). */
export const DockedContext = createContext(false);

/** What agent `id` asks, at the end of its conversation on a card; read only once it asks something. */
export function QuestionDock({ id }: { readonly id: SessionId }) {
	const { now, camera } = useStill();
	const zoom = useCamera(camera, ({ value }) => value.zoom);
	const asks = useNow(now, ({ data }) => data.questions.some(({ session }) => session === id));
	/** Who waits for a task of its, by name. */
	const waiting = useNow(now, ({ data }) =>
		data.tasks
			.filter(({ to, state }) => to === id && state === "open")
			.map(({ from }) => data.agents.find((agent) => agent.id === from)?.name ?? "An agent")
			.join("\n"),
	);
	const others = useMemo(() => [...new Set(waiting.split("\n").filter((name) => name !== ""))], [waiting]);
	return asks ? <Asks id={id} others={others} zoom={zoom} /> : null;
}

/** The same wherever else a conversation is shown: a part of its composer, which it stands with. */
export function AtEnd({ where: { session, conversation } }: ComposerButtonProps) {
	const docked = useContext(DockedContext);
	return docked || session === undefined ? null : <OfMain conversation={conversation} session={session} />;
}

/** Only an agent itself asks, none of its subagents. */
function OfMain({ session, conversation }: { readonly session: SessionId; readonly conversation: string | undefined }) {
	const main = useMainConversation(session);
	return main.kind === "ready" && main.main === conversation ? <Asks id={session} others={NOBODY} zoom={1} /> : null;
}

/** What is pressed or typed there isn't the composer's, though React takes it for a part of that. */
const keep = (event: SyntheticEvent) => event.stopPropagation();

function Asks({
	id,
	others,
	zoom,
}: {
	readonly id: SessionId;
	readonly others: readonly string[];
	/** How large the card it is on is shown. */
	readonly zoom: number;
}) {
	const by = useRef<HTMLElement>(null);
	const { open, drafts, may } = useAsked(id);
	const end = useEnd(by, open.length > 0);
	const isAway = useAway(end);
	useEffect(() => (end === undefined ? undefined : stickFoot(end, zoom)), [end, zoom]);
	const [turned, setTurned] = useState<ReadonlySet<string>>(new Set());
	const turn = (which: string) =>
		setTurned((was) =>
			was.has(which) ? new Set([...was].filter((one) => one !== which)) : new Set([...was, which]),
		);
	const left = open.reduce((all, one) => all + one.left.length, 0);
	const count = counted(left, "question");
	/** What scrolls the form that was just sent. */
	const sent = useRef<HTMLElement>(undefined);
	// biome-ignore lint/correctness/useExhaustiveDependencies: once what was sent is gone from the form, and the page is as long as it is then.
	useEffect(() => {
		const scroller = sent.current;
		sent.current = undefined;
		if (scroller !== undefined) {
			setTimeout(() => followEnd(scroller), GONE_MS);
		}
	}, [left]);
	const form = (
		<TranscriptColumn>
			{/* biome-ignore lint/a11y/noNoninteractiveElementInteractions: it only keeps from the composer what isn't its own. */}
			<section
				aria-label="Questions for you"
				className={styles.dock}
				data-kurowire-dock=""
				data-kurowire-solid=""
				onChange={keep}
				onClick={keep}
				onKeyDown={keep}
				onMouseDown={keep}
				onPaste={keep}
				onPointerDown={keep}
				onSubmit={keep}
			>
				{open.map((asked) => {
					// One it can go on without stands there in a line, until it is opened.
					const isOpen = asked.waits !== turned.has(asked.id);
					return (
						<article className={styles.asked} data-open={isOpen ? "" : undefined} key={asked.id}>
							<Head asked={asked} isOpen={isOpen} onTurn={() => turn(asked.id)} />
							{isOpen ? (
								<FromPi
									asked={asked}
									kept={drafts.find((draft) => draft.id === asked.id)?.reply}
									may={may}
									onSent={() => {
										sent.current = end?.scroller;
									}}
									others={asked.waits ? others : NOBODY}
								/>
							) : null}
						</article>
					);
				})}
			</section>
		</TranscriptColumn>
	);
	return (
		<>
			<i data-kurowire-by="" hidden={true} ref={by} />
			{end === undefined || open.length === 0 ? null : (
				<>
					{createPortal(form, end.last)}
					{createPortal(
						isAway ? (
							<button
								className={styles.pill}
								data-kurowire-to-question=""
								onClick={() => showForm(end, "smooth")}
								onMouseDown={(event) => event.preventDefault()}
								type="button"
							>
								{count} <ArrowDownwardIcon />
							</button>
						) : null,
						end.edge,
					)}
				</>
			)}
		</>
	);
}

/** How long after an answer was sent the page is without its question. */
const GONE_MS = 60;

/** How long after the form came its place is seen to: the page may still be laying out what stands before it. */
const SETTLES_MS = 900;
/** What a person moves a conversation by. */
const MOVES = ["wheel", "touchmove", "pointerdown", "keydown"] as const;

/**
 * Whether the form is out of sight, one having scrolled away. As it comes, one who is at the end sees it from its beginning;
 * from the first move of theirs on, nothing moves them.
 */
function useAway(end: End | undefined): boolean {
	const [isAway, setIsAway] = useState(false);
	useEffect(() => {
		if (end === undefined) {
			return;
		}
		const { scroller, last } = end;
		let settles = performance.now() + SETTLES_MS;
		const stay = () => {
			settles = 0;
		};
		for (const move of MOVES) {
			scroller.addEventListener(move, stay, { passive: true });
		}
		let isFirst = true;
		const grown = new ResizeObserver(() => {
			if (performance.now() < settles && (!isFirst || wasAtEnd(end) || isAtBottom(scroller))) {
				isFirst = false;
				showForm(end);
			}
		});
		grown.observe(last);
		if (scroller.firstElementChild !== null) {
			grown.observe(scroller.firstElementChild);
		}
		const seen = new IntersectionObserver(([entry]) => setIsAway(entry?.isIntersecting === false), {
			root: scroller,
		});
		seen.observe(last);
		return () => {
			for (const move of MOVES) {
				scroller.removeEventListener(move, stay);
			}
			grown.disconnect();
			seen.disconnect();
			setIsAway(false);
		};
	}, [end]);
	return isAway;
}

/** The form over the questions as Pi has them. Pi tells them to those it asks: to who may answer. */
function FromPi({
	asked,
	may,
	...more
}: {
	readonly asked: Asked;
	readonly kept: Reply | undefined;
	readonly may: boolean;
	readonly others: readonly string[];
	readonly onSent: () => void;
}) {
	const { shown, unavailable } = useRequest(may ? asked.id : undefined);
	if (shown?.available === true) {
		return <MatterForm asked={asked} matter={shown.input as Matter} may={may} {...more} />;
	}
	return may && !unavailable ? null : <p className={styles.note}>Whoever may write to this agent can answer it.</p>;
}

function Head({
	asked: { at, left, about, all },
	isOpen,
	onTurn,
}: {
	readonly asked: Asked;
	readonly isOpen: boolean;
	readonly onTurn: () => void;
}) {
	const count = left.length < all ? `${left.length} left of ${all}` : counted(all, "question");
	return (
		<header className={styles.head}>
			<QuestionIcon />
			<strong>{about}</strong>
			<span>{count}</span>
			<TimeAgo at={at} />
			<IconButton aria-expanded={isOpen} aria-label={isOpen ? `Fold ${about}` : `Open ${about}`} onClick={onTurn}>
				{isOpen ? <ExpandMoreIcon /> : <ExpandLessIcon />}
			</IconButton>
		</header>
	);
}

/** The same in Pi's Inbox. Its question stands over it there where it is one alone. */
export function RequestForm({
	request,
	workspace,
	input,
	status,
	compact,
}: RequestFormProps<Matter, Static<typeof QuestionsRequest.answer>>) {
	if (compact) {
		// In a conversation it stands at the end, not where it was asked: its card isn't shown there.
		return <i data-kurowire-docked="" hidden={true} />;
	}
	return status === "open" ? <OneForm id={request} matter={input} session={sessionOf(workspace)} /> : null;
}

function OneForm({
	id,
	matter,
	session,
}: {
	readonly id: string;
	readonly matter: Matter;
	readonly session: SessionId;
}) {
	const { open, drafts, may } = useAsked(session);
	const asked = open.find((one) => one.id === id);
	return asked === undefined ? null : (
		<MatterForm
			asked={asked}
			isNamed={true}
			matter={matter}
			kept={drafts.find((draft) => draft.id === id)?.reply}
			may={may}
			onSent={() => undefined}
			others={NOBODY}
		/>
	);
}

/** What Pi says over it: a question that is alone, else what they are about. */
export const RequestName = ({ input: { about, questions } }: { readonly input: Matter }) =>
	questions.length === 1 ? questions[0]?.question : `${about}: ${questions.length} questions`;
