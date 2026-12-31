// What an agent asks, on its card seen from afar on a desk. Where the question and each of its answers has room one answers right
// there: one picks, sees what is picked, and sends it, as on the card near. Else its words are what one presses, and the form opens
// beside the card.

import { EditIcon } from "@earendil-works/pi-roam/v1/web";
import {
	type CSSProperties,
	type KeyboardEvent,
	type MouseEvent,
	type SyntheticEvent,
	useEffect,
	useEffectEvent,
	useId,
} from "react";
import { QuestionIcon, SuggestedIcon } from "../icons.tsx";
import { type Doing, useStill } from "../kurowire.ts";
import { flag } from "../parts/flag.ts";
import { useBegun, useReply } from "../questions/held.ts";
import { AnswerHere, useAsking } from "../questions/here.tsx";
import { NOTHING, picked, replied } from "../questions/kept.ts";
import type { Agent } from "../shapes.ts";
import { answersOn, LINE } from "../stores/levels.ts";
import { measures } from "../stores/measures.ts";
import { plainWords } from "../words.ts";
import styles from "./answers.module.css";
import { type Alone, useAlone, useQuestion } from "./question.ts";
import { useRooms } from "./room.ts";

/** Whether what one points with is a finger: it needs more room (`answers.module.css`). */
const FINGER = matchMedia("(pointer: coarse)");

interface Shown {
	readonly agent: Agent;
	readonly does: Doing;
	/** How much room there is for all of it, as many times as its letters are large. */
	readonly high: number;
}

export function Asks(shown: Shown) {
	const alone = useAlone(shown.agent);
	return alone === undefined ? <Opener {...shown} /> : <OnCard {...shown} alone={alone} />;
}

/**
 * Pressed, the form opens beside the card. What it asks by Pi's own way has Pi's form, on the card itself: it comes near for that,
 * as what one has begun to answer is kept there alone.
 */
function Opener({ agent, does, high }: Shown) {
	const { acts } = useStill();
	const words = useQuestion(agent, does);
	const isOurs = useAsking(agent.id) !== undefined;
	return (
		<div className={styles.opens} data-comes="" style={{ "--lines": Math.floor(high / LINE) } as CSSProperties}>
			{isOurs ? (
				<AnswerHere className={styles.words} id={agent.id}>
					<QuestionIcon />
					{words}
				</AnswerHere>
			) : (
				<button
					className={styles.words}
					data-kurowire-answer=""
					onClick={() => acts.answer(agent)}
					onDoubleClick={keep}
					onPointerDown={keep}
					type="button"
				>
					<QuestionIcon />
					{words}
				</button>
			)}
		</div>
	);
}
/** Under it is the card, which is dragged and opened by its presses. */
const keep = (event: SyntheticEvent): void => event.stopPropagation();

/** The same with its answers below it, if all of that has room. */
function OnCard({ alone, ...shown }: Shown & { readonly alone: Alone }) {
	const { agent, high } = shown;
	const { matter, one } = alone;
	const { because = "", choices = [], question, several = false, suggested = [] } = one;
	const more = [because, several ? "Pick as many as you like." : ""].map(plainWords).filter(Boolean).join(" ");
	const [asks = 0, tells = 0] = useRooms(agent.id, [0, 0], (size, from) =>
		answersOn(size, from, {
			corner: measures().corners.card,
			high,
			question: question.length,
			more: more.length,
			choices: choices.map((choice) => ({ letters: choice.length, isSuggested: suggested.includes(choice) })),
			isFinger: FINGER.matches,
		}),
	);
	const isAll = (more === "" || tells > 0) && (matter.look?.length ?? 0) === 0;
	return asks === 0 ? (
		<Opener {...shown} />
	) : (
		<Answers {...alone} asks={asks} isAll={isAll} more={tells > 0 ? more : ""} tells={tells} />
	);
}

/** A press on one of its buttons isn't one on the card under it. */
const keepPress = (event: SyntheticEvent): void => {
	if ((event.target as Element).closest("button, label") !== null) {
		event.stopPropagation();
	}
};

function Answers({
	asked,
	matter,
	at,
	one: { choices = [], question, several = false, suggested = [] },
	asks,
	more,
	tells,
	isAll,
}: Alone & {
	/** In how many lines the question may stand, and what else there is to know: `more`. */
	readonly asks: number;
	readonly tells: number;
	readonly more: string;
	/** Whether that is all of it. */
	readonly isAll: boolean;
}) {
	const { camera } = useStill();
	const begun = useBegun(asked.session);
	const kept = begun?.drafts.find((draft) => draft.id === asked.id)?.reply;
	const { reply, write, onLeft, pending, error, send } = useReply(asked, matter, kept);
	const id = useId();
	const said = reply.each[at] ?? NOTHING;
	// What is sent with it is seen: one's own words, begun in the form.
	const words = plainWords([said.words, reply.all].filter((each) => each.trim() !== "").join(" · "));
	const isNothing = said.picks.length === 0 && words === "";
	// Until it is known what was filled in before, nothing can be.
	const isOff = pending || begun?.may !== true;
	// Once it is kept that counts: one may go on in the form beside the card, or in another window.
	const letGo = useEffectEvent(onLeft);
	useEffect(() => {
		if (kept !== undefined) {
			letGo();
		}
	}, [kept]);
	const pick = (choice: string) => write(replied(reply, matter, at, picked(said, choice, several)));
	/** While the view moves what is under the pointer changes: a press there isn't meant for it. */
	const onClick = (event: MouseEvent) => {
		if (camera.moving) {
			event.preventDefault();
			event.stopPropagation();
		}
	};
	const onKeyDown = (event: KeyboardEvent) => {
		const { currentTarget, key, target } = event;
		if (key === "Escape" || !currentTarget.contains(target as Element)) {
			return;
		}
		event.stopPropagation();
		if (key === "Enter" && target instanceof HTMLInputElement && !(isNothing || isOff)) {
			event.preventDefault();
			void send(reply);
		}
	};
	return (
		// biome-ignore lint/a11y/noStaticElementInteractions: it only keeps from the card under it what is pressed and typed there.
		// biome-ignore lint/a11y/noNoninteractiveElementInteractions: the same.
		<div
			className={styles.answers}
			data-comes=""
			data-kurowire-answers=""
			onClickCapture={onClick}
			onDoubleClick={keepPress}
			onKeyDown={onKeyDown}
			onPointerDown={keepPress}
		>
			<p className={styles.words} id={id} style={{ "--lines": asks } as CSSProperties}>
				{plainWords(question)}
			</p>
			{more === "" ? null : (
				<p className={styles.more} style={{ "--lines": tells } as CSSProperties}>
					{more}
				</p>
			)}
			<fieldset aria-labelledby={id} className={styles.choices} disabled={isOff}>
				{choices.map((choice) => (
					<label
						className={styles.choice}
						data-kurowire-choice={choice}
						data-picked={flag(said.picks.includes(choice))}
						key={choice}
					>
						<input
							checked={said.picks.includes(choice)}
							name={id}
							onChange={() => pick(choice)}
							// A picked one can be let go again.
							onClick={() => (!several && said.picks.includes(choice) ? pick(choice) : undefined)}
							type={several ? "checkbox" : "radio"}
						/>
						<span>{plainWords(choice)}</span>
						{suggested.includes(choice) ? (
							<span className={styles.hint} title="Suggested">
								<SuggestedIcon />
							</span>
						) : null}
					</label>
				))}
			</fieldset>
			<footer className={styles.foot}>
				<AnswerHere className={styles.own} id={asked.session}>
					<EditIcon />
					<span>{words || (isAll ? "In your words" : "More")}</span>
				</AnswerHere>
				{error === undefined ? null : (
					<output className={styles.error} title={error}>
						{error}
					</output>
				)}
				<button
					className={styles.send}
					data-kurowire-send=""
					data-pending={flag(pending)}
					disabled={isNothing || isOff}
					onClick={() => void send(reply)}
					type="button"
				>
					{pending ? "Sending" : "Send"}
				</button>
			</footer>
		</div>
	);
}
