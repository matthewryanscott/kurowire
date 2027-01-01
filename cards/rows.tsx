// What was said in a conversation and done between, as still text (`still.tsx`): each row as Pi's transcript draws it, from
// the same parts.

import { githubTags } from "@earendil-works/elanor-markdown/core";
import { Markdown, type MarkdownHeadingProps } from "@earendil-works/elanor-markdown/react";
import { CopyButton, FileCard, Heading, Marker, Message, Notice, Ticker } from "@earendil-works/elanor-react";
import { formatTime } from "@earendil-works/pi-roam/v1";
import {
	BuildIcon,
	ChevronRightIcon,
	RequestCard,
	StopCircleIcon,
	useMe,
	useMessageText,
	useRegistry,
	useRequest,
} from "@earendil-works/pi-roam/v1/web";
import {
	AnswerFoot,
	type AnswerFootProps,
	type MessageSender,
	SenderLine,
	ToolCards,
} from "@earendil-works/pi-roam/v1/web/transcript";
import { type ComponentProps, memo } from "react";
import type { By, Deed, Row } from "../ends/shape.ts";
import { QuestionsRequest } from "../questions/kept.ts";
import { DAY, lasted, SECOND } from "../time.ts";
import { counted } from "../words.ts";
import { CodeOrFile } from "./chips.tsx";
import styles from "./still.module.css";

/** Which conversation the rows are of. */
type Where = ComponentProps<typeof RequestCard>["at"];

/**
 * One row; those that didn't change are the same objects, and aren't drawn again as others come. `at` stays the same one.
 * `grows`: more of it comes.
 */
export const RowView = memo(function RowViewView({
	row,
	at,
	grows,
}: {
	readonly row: Row;
	readonly at: Where;
	readonly grows: boolean;
}) {
	switch (row.kind) {
		case "request":
			return <OfPi at={{ ...at, entry: row.entry }} request={row.request} />;
		case "asked":
			return <Asked {...row} text={row.more ? `${row.text}…` : row.text} />;
		case "did":
			return <Did {...row} />;
		case "said":
			return <Said {...row} grows={grows} />;
		default:
			return row.how === "stopped" ? (
				<Marker.Root placement="start">
					<Marker.Label>
						<StopCircleIcon />
						Stopped
					</Marker.Label>
				</Marker.Root>
			) : (
				<Notice.Root defaultOpen={true} live={false} semantic="negative">
					<Notice.Icon />
					<Notice.Title>
						{row.how === "answer" ? "The answer failed" : "The run ended without an answer"}
					</Notice.Title>
					{row.why === "" ? null : <Notice.Detail>{row.why}</Notice.Detail>}
				</Notice.Root>
			);
	}
});

/** What it asked by Pi's own way. What a script of its asked by ours looks the same until Pi says what it is. */
function OfPi({ request, at }: Required<ComponentProps<typeof RequestCard>>) {
	const { view } = useRequest(request);
	return view === undefined || view.type === QuestionsRequest.name ? null : <RequestCard at={at} request={request} />;
}

const senderOf = ({ kind, name }: By): MessageSender => {
	switch (kind) {
		case "person":
			return { kind, name };
		case "plugin":
			return { kind, name };
		default:
			return { kind: "agent", title: name };
	}
};

/** What was said to the agent; without `at`: it hasn't read it yet, without `by`: this moment, by the person here. */
export function Asked({ text, by, at }: { readonly text: string; readonly by?: By; readonly at?: number }) {
	const me = useMe();
	const isOwn = by === undefined || (by.kind === "person" && me?.kind === "person" && by.id === me.person);
	const time = at === undefined ? undefined : timeOf(at);
	return (
		<Message.Root align={isOwn ? "end" : "start"} pending={at === undefined} time={time?.label}>
			<Message.Bubble className={styles.bubble}>
				{isOwn || by === undefined ? null : <SenderLine sender={senderOf(by)} />}
				<Message.Text showLessLabel="Show less" showMoreLabel="Show more">
					<p className={styles.words}>{text}</p>
				</Message.Text>
				{time === undefined ? null : (
					<Message.Info>
						{isOwn ? <Message.Status /> : null}
						<Message.Time dateTime={time.dateTime} />
					</Message.Info>
				)}
			</Message.Bubble>
		</Message.Root>
	);
}

type DidRow = Extract<Row, { kind: "did" }>;

/** How long it took, in whole seconds as Pi counts them. */
const took = (ms: number): string => lasted(Math.max(0, Math.floor(ms / SECOND)) * SECOND);

/** What it did between two texts, in one line, and in one each what Pi has as a row of its own: what it opened or made. */
function Did({ tools, inside, steps, failed, from, to }: DidRow) {
	const known = useRegistry(ToolCards);
	const say = useMessageText();
	/** What was done, in the words Pi's own cards have for it. */
	const wordsOf = ({ tool, times }: Deed, at: number): string => {
		const place = at === 0 ? "first" : "later";
		const { message, count } = known?.get(tool)?.value.card.summary?.(times, place) ?? {};
		if (message !== undefined) {
			return say(message.params.length === 0 ? { ...message, params: [count ?? times] } : message);
		}
		return `${at === 0 ? "Used" : "used"} ${tool}${times === 1 ? "" : ` ${times} times`}`;
	};
	const isOwn = ({ tool }: Deed): boolean => known?.get(tool)?.value.card.standalone === true;
	const rest = tools.filter((deed) => !isOwn(deed));
	const left = tools.filter(isOwn).reduce((sum, { times }) => sum - times, steps);
	return (
		<>
			{left > 0 ? (
				<Ticker.Root active={false}>
					<Ticker.Line
						className={styles.line}
						render={(line) => (
							<button {...line} data-kurowire-onward="steps" title="Show its steps" type="button" />
						)}
					>
						<Ticker.Viewport>
							<Ticker.Item value="done">
								{rest.map(wordsOf).join(", ") || "Thought"}
								<span className={styles.extra}>{counted(left, "step")}</span>
								{failed === 0 ? null : (
									<span className={styles.extra} data-negative="">
										{`${failed} failed`}
									</span>
								)}
							</Ticker.Item>
						</Ticker.Viewport>
						<Ticker.End aria-hidden={true}>
							<span>{took(to - from)}</span>
							<ChevronRightIcon />
						</Ticker.End>
					</Ticker.Line>
				</Ticker.Root>
			) : null}
			{[...tools, ...inside].filter(isOwn).map((deed) => (
				<FileCard.Root className={styles.made} key={deed.tool}>
					<FileCard.Icon>
						<BuildIcon />
					</FileCard.Icon>
					<FileCard.Title render={<button data-kurowire-onward="made" title="Show it" type="button" />}>
						{wordsOf(deed, 0)}
					</FileCard.Title>
				</FileCard.Root>
			))}
		</>
	);
}

/** Headings as Pi has them in an answer: they begin below the page's own, and are smaller. */
const LEVEL = { 1: 2, 2: 3, 3: 4, 4: 5, 5: 6, 6: 6 } as const;
const SIZE = { 1: 4, 2: 5, 3: 6, 4: 6, 5: 6, 6: 6 } as const;
const PARTS = {
	heading: ({ depth, children }: MarkdownHeadingProps) => (
		<Heading dir="auto" level={LEVEL[depth]} size={SIZE[depth]}>
			{children}
		</Heading>
	),
	inlineCode: CodeOrFile,
};

function Said({ text, at, final, grows, more }: Extract<Row, { kind: "said" }> & { readonly grows: boolean }) {
	const time = timeOf(at);
	const copy = <CopyButton aria-label="Copy answer" density="compact" value={text} />;
	return (
		<article className={styles.answer} data-transcript-answer={final && !more ? "final" : "note"}>
			<div className={styles.prose} data-transcript-markdown="">
				<Markdown allowedTags={githubTags} breaks={true} components={PARTS} text={text} writing={grows} />
			</div>
			{final === true ? (
				<AnswerFoot
					answer={{ key: String(at), markdown: text }}
					arrived={false}
					BuiltIn={PlainFoot}
					copy={copy}
					quote={null}
					quoteButton={null}
					time={time}
					timeNode={
						<time className={styles.time} dateTime={time.dateTime}>
							{time.label}
						</time>
					}
				/>
			) : null}
		</article>
	);
}

const PlainFoot = ({ copy, timeNode }: AnswerFootProps) => (
	<>
		{copy}
		{timeNode}
	</>
);

const CLOCK = { hour: "2-digit", minute: "2-digit", hourCycle: "h23" } as const;
const WEEKDAY = { weekday: "long" } as const;
const DATE = { day: "numeric", month: "short" } as const;
const DATE_IN_YEAR = { ...DATE, year: "numeric" } as const;
const DAYS_IN_WEEK = 7;
const dayOf = (at: Date): number => new Date(at.getFullYear(), at.getMonth(), at.getDate()).getTime();

/** On what day `at` was, before its time of day; nothing for today. */
function dayAt(at: Date): string {
	const now = new Date();
	const days = Math.round((dayOf(now) - dayOf(at)) / DAY);
	if (days <= 1) {
		return days === 1 ? "Yesterday " : "";
	}
	if (days < DAYS_IN_WEEK) {
		return `${formatTime(at.getTime(), WEEKDAY)} `;
	}
	return `${formatTime(at.getTime(), at.getFullYear() === now.getFullYear() ? DATE : DATE_IN_YEAR)}, `;
}

/** When something was said, as Pi has it. */
function timeOf(at: number): { readonly label: string; readonly dateTime: string } {
	const date = new Date(at);
	return { label: dayAt(date) + formatTime(at, CLOCK), dateTime: date.toISOString() };
}
