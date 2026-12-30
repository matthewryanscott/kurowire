// What stands inside: a conversation with its box, a cell with who is in it, a note, a group of notes.

import { Button, Composer, IconButton } from "@earendil-works/elanor-react";
import { memo, type ReactNode, useRef, useState } from "react";
import { QuestionIcon, SuggestedIcon } from "../../../icons.tsx";
import { Kuro } from "../../../kuro.tsx";
import { StepsBar } from "../../../parts/steps-bar.tsx";
import { faceOf, lineOf, Sign } from "./cards.tsx";
import styles from "./phone.module.css";
import { AddIcon, ArrowDownwardIcon, CheckIcon, ChevronRightIcon, CloseIcon, DescriptionIcon, EditIcon } from "./pi.ts";
import { useKeyboard, writeIn } from "./room.ts";
import { Said, Words } from "./talk.tsx";
import type { Agent, Cell, Group, Item, Matter, Note, Tone } from "./world.ts";

export interface Does {
	readonly write: (id: string, text: string) => void;
	readonly answer: (id: string, said: readonly string[] | undefined) => void;
	readonly edit: (id: string, text: string) => void;
	readonly open: (id: string) => void;
	readonly sheet: (name: "plan" | "file" | "steps") => void;
}

/** Why one goes to somebody next. */
const NEXT: Readonly<Partial<Record<Tone, string>>> = {
	needs: "asks you something",
	failed: "failed",
	answered: "is done",
};

/** What one has begun to write stays with whom it is for. */
const drafts = new Map<string, string>();

/** The box one writes in: Elanor's composer, as Pi's own is. */
export function Box({
	id,
	placeholder,
	onSend,
	works = false,
}: {
	readonly id: string;
	readonly placeholder: string;
	readonly onSend: (text: string) => void;
	readonly works?: boolean;
}) {
	const [text, setText] = useState(drafts.get(id) ?? "");
	const change = (next: string) => {
		drafts.set(id, next);
		setText(next);
	};
	const send = () => {
		if (text.trim() !== "") {
			onSend(text.trim());
			change("");
			// As Pi's own box does: the answer has the screen.
			if (matchMedia("(pointer: coarse)").matches && document.activeElement instanceof HTMLElement) {
				document.activeElement.blur();
			}
		}
	};
	return (
		<Composer.Root
			onSubmit={send}
			onValueChange={(value) => change(value.map((part) => (typeof part === "string" ? part : "")).join(""))}
			submitShortcut="mod-enter"
			toText={(value) => value.map((part) => (typeof part === "string" ? part : "")).join("")}
			value={text === "" ? [] : [text]}
		>
			<Composer.Panel>
				<Composer.InputGroup data-composer-field="">
					<div className={styles.boxRow}>
						<Composer.Attach />
						<div className={styles.words}>
							<Composer.Prompt
								aria-label={placeholder}
								className={styles.prompt}
								maxRows={5}
								placeholder={placeholder}
							/>
						</div>
						{works && text === "" ? (
							<Composer.Stop
								key="stop"
								render={<button data-hierarchy="tertiary" type="button" />}
								semantic="information"
							/>
						) : (
							<Composer.Submit disabled={text.trim() === ""} key="send" />
						)}
					</div>
				</Composer.InputGroup>
			</Composer.Panel>
		</Composer.Root>
	);
}

/** Its plan, in a line that opens all of it. While one writes, the line gives its room up, and its bar stays. */
const PlanLine = ({ agent, onOpen }: { readonly agent: Agent; readonly onOpen: () => void }) => {
	const { plan } = agent;
	return plan === undefined ? null : (
		<button className={styles.planLine} data-inside="" onClick={onOpen} type="button">
			<span>{plan.steps[plan.done] ?? "All done"}</span>
			<small>
				{plan.done} of {plan.steps.length}
			</small>
			<StepsBar done={plan.done} of={plan.steps.length} />
		</button>
	);
};

/** What an agent asks, at the end of what it said: every answer as wide as the screen, to be hit by a thumb. */
function Asks({
	matter,
	picks,
	onPicks,
}: {
	readonly matter: Matter;
	readonly picks: readonly string[];
	readonly onPicks: (picks: readonly string[]) => void;
}) {
	/** Which question one is about to answer in one's own words, and those where the field for that is open. */
	const [writes, setWrites] = useState<number>();
	const [open, setOpen] = useState<ReadonlySet<number>>(new Set());
	const put = (at: number, what: string) =>
		onPicks(matter.questions.map((_one, n) => (n === at ? what : (picks[n] ?? ""))));
	return (
		<section aria-label={`Questions for you: ${matter.about}`} className={styles.asks} data-asks="">
			<header>
				<QuestionIcon />
				<strong>{matter.about}</strong>
				<span>{matter.questions.length === 1 ? "1 question" : `${matter.questions.length} questions`}</span>
			</header>
			{matter.questions.map(({ question, because, choices, suggested }, at) => {
				const own = picks[at] !== undefined && picks[at] !== "" && !choices.includes(picks[at] ?? "");
				return (
					<fieldset aria-label={question} key={question}>
						<h4>{question}</h4>
						{because === undefined ? null : <p className={styles.quiet}>{because}</p>}
						{choices.map((choice) => (
							<label className={styles.choice} key={choice}>
								<input
									checked={picks[at] === choice}
									name={question}
									onChange={() => put(at, choice)}
									type="radio"
								/>
								<span>{choice}</span>
								{choice === suggested ? (
									<em>
										<SuggestedIcon />
										Suggested
									</em>
								) : null}
								<i>
									<CheckIcon />
								</i>
							</label>
						))}
						{writes === at || open.has(at) || own ? (
							<textarea
								aria-label={`In your words: ${question}`}
								className={styles.own}
								onChange={({ target }) => put(at, target.value)}
								placeholder="In your words"
								ref={(field) => {
									if (field !== null && writes === at) {
										setWrites(undefined);
										setOpen((was) => new Set([...was, at]));
										writeIn(field);
									}
								}}
								rows={1}
								value={own ? picks[at] : ""}
							/>
						) : (
							<button className={styles.choice} data-own="" onClick={() => setWrites(at)} type="button">
								<EditIcon />
								<span>In your words</span>
							</button>
						)}
					</fieldset>
				);
			})}
		</section>
	);
}

/** How far one has scrolled up, in pixels, before the way back to the end is offered. */
const LEFT = 160;
/** Whether one has left the end; where something is asked, whether the question is out of sight: as long as any of it is there, the foot is its. */
function isLeft(talk: HTMLElement): boolean {
	const asks = talk.querySelector("[data-asks]");
	return asks === null
		? talk.scrollTop < -LEFT
		: asks.getBoundingClientRect().top > talk.getBoundingClientRect().bottom - LEFT / 2;
}

export const AgentPage = memo(function AgentPageView({
	agent,
	isHere,
	next,
	does,
}: {
	readonly agent: Agent;
	readonly isHere: boolean;
	/** Who has something for the person next, while one goes round among those. */
	readonly next: Agent | undefined;
	readonly does: Does;
}) {
	const { id, name, talk, asks, tone } = agent;
	const scroller = useRef<HTMLDivElement>(null);
	const [isAway, setAway] = useState(false);
	const [picks, setPicks] = useState<readonly string[]>([]);
	const keyboard = useKeyboard();
	const answered = picks.filter((pick) => pick !== "").length;
	const isAsking = asks !== undefined;
	const send = (said: readonly string[] | undefined) => does.answer(id, said);
	return (
		<>
			<PlanLine agent={agent} onOpen={() => does.sheet("plan")} />
			<div className={styles.rides} data-rides="">
				<div
					className={styles.talk}
					data-talk=""
					onScroll={({ currentTarget }) => setAway(isLeft(currentTarget))}
					ref={scroller}
				>
					<div className={styles.rows}>
						{(isHere ? talk : talk.slice(-4)).map((row, at) => (
							<Said key={`${row.at}${row.by}${at}`} onSteps={() => does.sheet("steps")} row={row} />
						))}
						{tone === "working" && talk.at(-1)?.by !== "steps" ? (
							<p className={styles.going}>
								<Sign tone="working" />
								{agent.now}
							</p>
						) : null}
						{asks === undefined ? null : <Asks matter={asks} onPicks={setPicks} picks={picks} />}
					</div>
				</div>
				<div className={styles.dock} data-main-foot="">
					{isAway ? (
						<IconButton
							aria-label="To the end"
							className={styles.toEnd}
							density="default"
							hierarchy="secondary"
							onClick={() => scroller.current?.scrollTo({ top: 0, behavior: "smooth" })}
						>
							<ArrowDownwardIcon />
						</IconButton>
					) : null}
					{next !== undefined && isHere && !isAsking && keyboard === 0 ? (
						<button className={styles.nextOne} onClick={() => does.open(next.id)} type="button">
							<Kuro mood={faceOf(next.tone)} />
							<span>
								Next: <b>{next.name}</b> {NEXT[next.tone]}
							</span>
							<ChevronRightIcon />
						</button>
					) : null}
					{isAsking && !isAway ? (
						<div className={styles.answerFoot}>
							<Button density="default" hierarchy="tertiary" onClick={() => send(undefined)}>
								Skip
							</Button>
							{answered === 0 && asks.questions.some(({ suggested }) => suggested !== undefined) ? (
								<Button
									hierarchy="tertiary"
									iconStart={<SuggestedIcon />}
									onClick={() => setPicks(asks.questions.map(({ suggested }) => suggested ?? ""))}
								>
									All as suggested
								</Button>
							) : null}
							<Button disabled={answered === 0} hierarchy="primary" onClick={() => send(picks)}>
								{answered > 0 && answered < asks.questions.length
									? `Send ${answered} of ${asks.questions.length}`
									: "Send"}
							</Button>
						</div>
					) : (
						<Box
							id={id}
							onSend={(text) => does.write(id, text)}
							placeholder={`Write to ${name}`}
							works={tone === "working"}
						/>
					)}
				</div>
			</div>
		</>
	);
});

/** Rows of what is in something: a press opens one. */
const Member = ({ item, onOpen }: { readonly item: Item; readonly onOpen: () => void }) => (
	<button className={styles.row} onClick={onOpen} type="button">
		{item.kind === "agent" ? <Kuro mood={faceOf(item.tone)} /> : <DescriptionIcon />}
		<span className={styles.rowWords}>
			<strong>{item.name}</strong>
			<small>{item.kind === "agent" ? lineOf(item) : (item as Note).by}</small>
		</span>
		{item.kind === "agent" ? <Sign tone={item.tone} /> : <ChevronRightIcon />}
	</button>
);

export const CellPage = ({
	cell,
	members,
	does,
}: {
	readonly cell: Cell;
	readonly members: readonly Item[];
	readonly does: Does;
}) => (
	<div className={styles.rides} data-rides="">
		<div className={styles.plain}>
			<p className={styles.goal}>{cell.goal}</p>
			<div className={styles.list}>
				{members.map((member) => (
					<Member item={member} key={member.id} onOpen={() => does.open(member.id)} />
				))}
				<button className={styles.row} data-add="" type="button">
					<AddIcon />
					<span className={styles.rowWords}>Spawn one in it</span>
				</button>
			</div>
			<p className={styles.quiet}>All of them reach each other, and {cell.lead}, who leads them.</p>
		</div>
		<div className={styles.dock}>
			<Box
				id={cell.id}
				onSend={(text) => does.write(cell.id, text)}
				placeholder={`Something for all ${members.length} to do`}
			/>
		</div>
	</div>
);

export function NotePage({ note, does }: { readonly note: Note; readonly does: Does }) {
	const [isWriting, setWriting] = useState(false);
	const field = useRef<HTMLTextAreaElement>(null);
	const tick = (line: number) => {
		const lines = note.text.split("\n");
		lines[line] = (lines[line] ?? "").replace(/^- \[(.)\]/u, (_all, was: string) => `- [${was === "x" ? " " : "x"}]`);
		does.edit(note.id, lines.join("\n"));
	};
	/** Puts `before` at the line's beginning, or takes it away. */
	const line = (before: string) => {
		const area = field.current;
		if (area === null) {
			return;
		}
		const from = area.value.lastIndexOf("\n", area.selectionStart - 1) + 1;
		const has = area.value.startsWith(before, from);
		area.setRangeText(has ? "" : before, from, from + (has ? before.length : 0), "end");
		does.edit(note.id, area.value);
	};
	const around = (mark: string) => {
		const area = field.current;
		if (area !== null) {
			const { selectionStart: from, selectionEnd: to, value } = area;
			area.setRangeText(`${mark}${value.slice(from, to)}${mark}`, from, to, "end");
			area.setSelectionRange(from + mark.length, to + mark.length);
			does.edit(note.id, area.value);
		}
	};
	// Keeps the keyboard: a press on one of these doesn't take the focus from the text.
	const stay = (event: { preventDefault: () => void }) => event.preventDefault();
	const tools: readonly (readonly [string, ReactNode, () => void])[] = [
		["Heading", <b key="h">H</b>, () => line("## ")],
		["Bold", <b key="b">B</b>, () => around("**")],
		["List", <span key="l">•&#8202;–</span>, () => line("- ")],
		["Box to tick", <CheckIcon key="t" />, () => line("- [ ] ")],
	];
	return (
		<div className={styles.rides} data-rides={isWriting ? undefined : ""}>
			{isWriting ? (
				<textarea
					aria-label={note.name}
					className={styles.writing}
					onChange={({ target }) => does.edit(note.id, target.value)}
					ref={(element) => {
						field.current = element;
						if (element !== null && document.activeElement !== element) {
							element.focus({ preventScroll: true });
						}
					}}
					value={note.text}
				/>
			) : (
				<div className={styles.plain} data-note="">
					<Words onTick={tick} text={note.text} />
					<p className={styles.quiet}>Written in by {note.by}</p>
				</div>
			)}
			{isWriting ? (
				<div className={styles.tools}>
					{tools.map(([name, sign, act]) => (
						<button
							aria-label={name}
							key={name}
							onClick={act}
							onMouseDown={stay}
							onPointerDown={stay}
							type="button"
						>
							{sign}
						</button>
					))}
					<Button hierarchy="primary" onClick={() => setWriting(false)}>
						Done
					</Button>
				</div>
			) : (
				<Button
					className={styles.pencil}
					hierarchy="primary"
					iconStart={<EditIcon />}
					onClick={() => setWriting(true)}
				>
					Write
				</Button>
			)}
		</div>
	);
}

export function GroupPage({
	group,
	notes,
	open,
	onOpen,
	does,
}: {
	readonly group: Group;
	readonly notes: readonly Note[];
	/** The one of its notes that is read. */
	readonly open: string | undefined;
	readonly onOpen: (id: string | undefined) => void;
	readonly does: Does;
}) {
	const note = notes.find(({ id }) => id === open);
	return note === undefined ? (
		<div className={styles.plain}>
			<div className={styles.list}>
				{notes.map((each) => (
					<Member item={each} key={each.id} onOpen={() => onOpen(each.id)} />
				))}
				<button className={styles.row} data-add="" type="button">
					<AddIcon />
					<span className={styles.rowWords}>A note in {group.name}</span>
				</button>
			</div>
		</div>
	) : (
		<div className={styles.opened}>
			<button className={styles.trail} onClick={() => onOpen(undefined)} type="button">
				<CloseIcon />
				{note.name}
			</button>
			<NotePage does={does} note={note} />
		</div>
	);
}
