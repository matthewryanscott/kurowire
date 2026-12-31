// What an agent asks a person, and what comes back: a matter with one or several questions, and an answer that may leave
// some of them open. Pure data and words: every facet imports it.

import {
	arr,
	bool,
	described,
	EpochMs,
	int,
	invalid,
	nul,
	obj,
	opt,
	PersonId,
	participant,
	type RequestId,
	SessionId,
	type Static,
	str,
	ThingId,
	union,
} from "@earendil-works/pi-roam/v1";
import { kurowirePlugin } from "../plugin.ts";
import { DAY } from "../time.ts";

/** The most letters of a matter's name, of a question, of what hangs on it, of a choice, and of one's own words. */
const MAX = { about: 40, question: 240, because: 500, choice: 80, words: 8000 };
/** The most questions in one matter, choices of one question, and things to look at first. */
const MOST = { questions: 6, choices: 6, look: 3 };
const LINK_MAX = 2000;

/** What a matter goes by, with Pi too. */
export const AskedId = str<RequestId>();

const Choice = str({ min: 1, max: MAX.choice });
export const One = obj({
	question: described(
		str({ min: 1, max: MAX.question }),
		"One question that can be answered as it stands, in plain words.",
	),
	because: opt(described(str({ max: MAX.because }), "What hangs on it: only what they need to decide.")),
	choices: opt(
		described(
			arr(Choice, { min: 2, max: MOST.choices }),
			"What they can pick; left out: they answer in words. They can always add words of their own, so none of them is Other.",
		),
	),
	several: opt(described(bool(), "Whether they may pick more than one.")),
	suggested: opt(
		described(
			arr(Choice, { max: MOST.choices }),
			"The choices you would take, word for word; empty where you have no leaning. Needed with `choices`.",
		),
	),
});
export type One = Static<typeof One>;

export const Matter = obj({
	about: described(str({ min: 1, max: MAX.about }), "What it is about, in a few words: its heading."),
	questions: arr(One, { min: 1, max: MOST.questions }),
	look: opt(
		described(
			arr(obj({ name: Choice, at: str({ min: 1, max: LINK_MAX }) }), { max: MOST.look }),
			"What to look at first: what each is called, and its web address or a file's path.",
		),
	),
	meanwhile: opt(
		described(
			str({ min: 1, max: MAX.because }),
			"What you go on with until the answer comes. Left out: nothing goes on without it, and a task you are at stays open until you have read it.",
		),
	),
});
export type Matter = Static<typeof Matter>;

/** What is said to one question; nothing picked and no words: it is left open. */
const Said = obj({
	picks: arr(Choice, { max: MOST.choices }),
	words: str({ max: MAX.words }),
});
export type Said = Static<typeof Said>;
/** What is said to a matter: to each of its questions, by their order, and to all of it. */
export const Reply = obj({ each: arr(Said, { max: MOST.questions }), all: str({ max: MAX.words }) });
export type Reply = Static<typeof Reply>;

/** What a person has filled in of a matter, and not sent. */
export const Draft = obj({ id: AskedId, reply: Reply });

/**
 * One answer on its way to the agent, or there: its words are only kept until then. `by`: who gave it; `null`: Kurowire
 * itself says what became of the question.
 */
const SENT = { at: EpochMs, name: str(), text: str(), delivered: bool() };
const Sending = obj({ ...SENT, by: union([PersonId, nul()]) });
export type Sending = Static<typeof Sending>;

/**
 * What Kurowire keeps of a matter. The questions are Pi's: a request, by the same id, which Pi stores, counts and shows in
 * its Inbox. Here is only what a request has no place for: which of its questions are open, as an answer settles a request
 * whole; the answers on their way, as Pi tells the agent only that there is one; and what the grid shows of it.
 */
const ASKED = {
	id: AskedId,
	grid: ThingId,
	session: SessionId,
	at: EpochMs,
	about: str(),
	/** Whether its agent can't go on without an answer. */
	waits: bool(),
	/** How many questions it has, and which of them are open, by their place in it. */
	all: int(),
	left: arr(int()),
};
/** As it was stored first, before a question could be closed. */
export const AskedV1 = obj({
	...ASKED,
	sendings: arr(obj({ at: EpochMs, by: PersonId, name: str(), text: str(), delivered: bool() })),
});
export const Asked = obj({
	...ASKED,
	sendings: arr(Sending),
	/** The task its agent was at as it asked; `null`: none. */
	task: union([str(), nul()]),
	/** Closed without an answer: why, in which run of the agent, by its first entry, if it did so itself, and whether a person saw it. */
	closed: union([obj({ at: EpochMs, because: str(), run: union([int(), nul()]), seen: bool() }), nul()]),
});
export type Asked = Static<typeof Asked>;

/** What of a matter the whole grid is told, while it is open, or closed and nobody saw that. */
export const OpenMatter = obj({
	id: AskedId,
	session: SessionId,
	at: EpochMs,
	about: str(),
	waits: bool(),
	closed: bool(),
});
export type OpenMatter = Static<typeof OpenMatter>;

/** For how many days Pi asks: as long as it can. */
const DAYS = 90;
/** A matter as Pi asks for it: in the conversation, wherever that is shown, and in the person's Inbox. */
export const QuestionsRequest = kurowirePlugin.request("questions", {
	version: 1,
	title: "Question",
	input: Matter,
	answer: obj({ text: str() }),
	answeredBy: { atLeast: participant },
	raisedBy: "agents",
	workerRaise: true,
	// Pi would tell the agent only that there is an answer: Kurowire brings it.
	notice: false,
	lasts: DAYS * DAY,
	// Read where Kurowire's own form isn't there.
	describe: ({ about, questions }) =>
		[
			about,
			...questions.map(({ question, choices }) => [question, choices?.join(" / ")].filter(Boolean).join(" ")),
		].join("\n"),
});

/** Refuses a matter that can't be answered as it is asked. */
export function checkMatter({ questions }: Matter): void {
	for (const { question, choices, suggested } of questions) {
		if (choices === undefined) {
			continue;
		}
		if (new Set(choices).size < choices.length) {
			throw invalid("args", `kurowire: two choices of "${question}" are the same`);
		}
		if (suggested === undefined) {
			throw invalid(
				"args",
				`kurowire: say in \`suggested\` what you would take of "${question}", or [] for no leaning`,
			);
		}
		const other = suggested.find((each) => !choices.includes(each));
		if (other !== undefined) {
			throw invalid("args", `kurowire: "${other}" is suggested, but it is no choice of "${question}"`);
		}
	}
}

/** What is said where nothing is yet. */
export const NOTHING: Said = { picks: [], words: "" };
/** `said` with `choice` picked, or let go where it was; of `several` the others stay. */
export const picked = ({ picks, words }: Said, choice: string, several: boolean): Said => ({
	picks: picks.includes(choice) ? picks.filter((each) => each !== choice) : [...(several ? picks : []), choice],
	words,
});
/** `reply` with `said` to question `at` of a matter. */
export const replied = (reply: Reply, { questions }: Pick<Matter, "questions">, at: number, said: Said): Reply => ({
	...reply,
	each: questions.map((_one, n) => (n === at ? said : (reply.each[n] ?? NOTHING))),
});

export const isSaid = (said: Said | undefined): said is Said =>
	said !== undefined && (said.picks.length > 0 || said.words.trim() !== "");

/** Which of the open questions `left` a reply answers. Words to all of it alone answer all of it. */
export function answeredBy({ each, all }: Reply, left: readonly number[]): readonly number[] {
	const said = left.filter((at) => isSaid(each[at]));
	return said.length === 0 && all.trim() !== "" ? left : said;
}

/** What was said to a question, as one line. */
const lineOf = ({ picks, words }: Said): string =>
	[picks.join(", "), words.trim() === "" ? "" : `“${words.trim()}”`].filter((part) => part !== "").join(". ");

/**
 * What the agent reads, and the person sees in the conversation: each question with what was said to it, so it means the
 * same after a compaction. `left`: what is open still.
 */
export function replyText({ about, questions }: Matter, { each, all }: Reply, left: readonly number[]): string {
	const numbered = (at: number, words: string) => (questions.length > 1 ? `${at + 1}. ${words}` : words);
	return [
		`[Answer to what you asked: ${about}]`,
		...questions.flatMap(({ question }, at) => {
			const said = each[at];
			return isSaid(said) ? [numbered(at, `${question} ${lineOf(said)}`)] : [];
		}),
		...(all.trim() === "" ? [] : [`${questions.length > 1 ? "To all of it: " : ""}“${all.trim()}”`]),
		...(left.length === 0
			? []
			: [
					`Not answered, and still open: ${left.map((at) => numbered(at, questions[at]?.question ?? "")).join(" ")}`,
				]),
	].join("\n");
}

/** The same for what a person skipped; `matter` `null`: Pi told only that they did. */
export const skipText = (about: string, matter: Matter | null, left: readonly number[]): string =>
	[
		`[No answer to what you asked: ${about}]`,
		...(matter === null ? [] : left.map((at) => matter.questions[at]?.question ?? "")),
		"The person skipped this. It is neither a yes nor a no: go on as you think right with what you may do, or leave it.",
	].join("\n");

/** What a person had filled in of a matter that was closed, to read it once more. */
export const draftText = ({ each, all }: Reply): string =>
	[...each.filter(isSaid).map(lineOf), all.trim()].filter((part) => part !== "").join(" · ");
