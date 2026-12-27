// What an agent asks a person, past the page: what is refused, what comes back and when, and what it means for a task.
import assert from "node:assert/strict";
import { after, afterEach, before, beforeEach, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import {
	BACKGROUND_CONTEXT as context,
	Request,
	RequestInbox,
	type SessionId,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { person, within } from "@earendil-works/pi-roam/v1/testing";
import { Asking } from "../questions/asking-contract.ts";
import { answeredBy, type Matter, type Reply, replyText } from "../questions/kept.ts";
import { AskedStore } from "../questions/store.ts";
import { sure } from "../sure.ts";
import { assign, call, kurowireServer, script, type World, world } from "./kit.ts";
import "./proof.ts";
import { STEPS, stepsIn } from "./steps.ts";

let server: Awaited<ReturnType<typeof kurowireServer>>;
let w: World;
before(async () => {
	server = await kurowireServer();
});
beforeEach(async () => {
	w = await world(server.t);
});
afterEach(() => w?.close());
const { runs } = stepsIn(() => w);
after(() => server?.close());

const COLOUR: Matter = {
	about: "Colour",
	questions: [{ question: "Which colour?", choices: ["Red", "Blue"], suggested: ["Blue"] }],
};
const TWO: Matter = {
	about: "Two things",
	questions: [
		{ question: "Which colour?", choices: ["Red", "Blue"], suggested: ["Blue"] },
		{ question: "What is it called?" },
	],
};
const ask = (matter: Matter) => call("ask_person", matter as never);
const sleeps = (seconds: number) => call("bash", { command: `sleep ${seconds}` });
const NOTHING = { picks: [], words: "" };
const picks = (...each: (string | null)[]): Reply => ({
	each: each.map((one) => (one === null ? NOTHING : { picks: [one], words: "" })),
	all: "",
});

type Held = Awaited<ReturnType<typeof heldBy>>;
const heldBy = async (session: SessionId, ctx: Parameters<Parameters<World["link"]["root"]>[0]>[0]) =>
	ctx.get(Asking, { session });
const asks = <T>(id: SessionId, fn: (held: Held, ctx: never) => Promise<T>, link = w.link): Promise<T> =>
	link.root(async (ctx) => fn(await heldBy(id, ctx), ctx as never), context);
/** What agent `id` asks once it asks `count` things. */
const open = (id: SessionId, count = 1) =>
	asks(id, (held, ctx) => until(held.open, (all) => all.length === count, within(`${count} open questions`, ctx)));
/** Answers what agent `id` asks. */
const answers = async (id: SessionId, reply: Reply | null, link = w.link) => {
	const [asked] = await open(id);
	await asks(id, (held, ctx) => held.answer({ id: sure(asked).id, reply }, ctx), link);
};
/** What Pi's Inbox has of agent `id`: every test here has the same person. */
const inbox = (id: SessionId) =>
	w.link.root(async (ctx) => {
		const held = await ctx.get(RequestInbox, {});
		return (await held.actionablePage({ limit: 50 }, ctx)).rows.filter(
			({ workspace }) => (workspace as string) === id,
		);
	}, context);
const over = (title: string) => w.tasks((all) => all.find((each) => each.title === title && each.state !== "open"));
const stateOf = async (title: string) => (await w.settled("tasks")).find((each) => each.title === title)?.state;

describe("what a person says", () => {
	it("is told with each question, so it means the same on its own, and says what is open still", () => {
		const { questions } = TWO;
		assert.equal(questions.length, 2);
		assert.equal(
			replyText(TWO, { each: [{ picks: ["Red"], words: " but dark " }, NOTHING], all: "" }, [1]),
			"[Answer to what you asked: Two things]\n1. Which colour? Red. “but dark”\nNot answered, and still open: 2. What is it called?",
		);
		assert.equal(
			replyText(COLOUR, { each: [{ picks: [], words: "Neither" }], all: "" }, []),
			"[Answer to what you asked: Colour]\nWhich colour? “Neither”",
		);
	});

	it("answers all of it where it is said to all of it alone, else what was picked or written", () => {
		assert.deepEqual(answeredBy({ each: [], all: "Do as you like" }, [0, 1]), [0, 1]);
		assert.deepEqual(answeredBy({ ...picks("Red", null), all: "Thanks" }, [0, 1]), [0]);
		assert.deepEqual(answeredBy({ each: [NOTHING, { picks: [], words: "  " }], all: "" }, [0, 1]), []);
	});
});

describe("a question", () => {
	it("is refused where it can't be answered as it stands, and says why", async () => {
		const bad = (more: object) => ask({ about: "x", questions: [{ question: "Which?", ...more }] });
		const id = await w.add("Ann", [
			bad({ choices: ["A", "A"], suggested: [] }),
			bad({ choices: ["A", "B"] }),
			bad({ choices: ["A", "B"], suggested: ["C"] }),
			"None went.",
		]);
		await w.tell(id, "Go");
		await w.heard(id, /None went/u);
		const all = await w.entriesIn(id);
		assert.match(all, /are the same/u);
		assert.match(all, /say in `suggested`/u);
		assert.match(all, /it is no choice of/u);
		assert.deepEqual(await w.settled("questions"), []);
		assert.equal((await inbox(id)).length, 0);
	});

	it("waits for the person, on the grid and in Pi's Inbox, and its answer sets the agent to work", async () => {
		const id = await w.add("Ann", [ask(COLOUR), "Asked.", "Blue it is."]);
		await w.tell(id, "Go");
		await w.heard(id, /Asked\./u);
		const [one] = await w.settled("questions", (all) => all.length === 1);
		assert.deepEqual([sure(one).session, sure(one).waits], [id, true]);
		assert.deepEqual(
			(await inbox(id)).map(({ request }) => request),
			[sure(one).id],
		);
		await answers(id, picks("Blue"));
		assert.match(await w.heard(id, /Blue it is/u), /\[Answer to what you asked: Colour\]\nWhich colour\? Blue\n/u);
		assert.match(await w.entriesIn(id), new RegExp(`"person":"${w.owner.person}"`, "u"));
		await w.settled("questions", (all) => all.length === 0);
		assert.equal((await inbox(id)).length, 0);
	});

	it("stays open where only some of it is answered, until the rest is", async () => {
		const id = await w.add("Ann", [ask(TWO), "Asked.", "One left.", "All there."]);
		await w.tell(id, "Go");
		await answers(id, picks("Red", null));
		assert.match(await w.heard(id, /One left/u), /still open: 2\. What is it called\?/u);
		assert.deepEqual((await open(id))[0]?.left, [1]);
		assert.equal((await inbox(id)).length, 1);
		await answers(id, { each: [NOTHING, { picks: [], words: "Nemo" }], all: "" });
		assert.match(await w.heard(id, /All there/u), /What is it called\? “Nemo”/u);
		assert.equal((await inbox(id)).length, 0);
	});

	it("is skipped, here or in Pi's Inbox, and the agent is told that this is neither a yes nor a no", async () => {
		const [ann, bob] = [
			await w.add("Ann", [ask(COLOUR), "Asked.", "I decide."]),
			await w.add("Bob", [ask(COLOUR), "Asked.", "I decide."]),
		];
		await Promise.all([w.tell(ann, "Go"), w.tell(bob, "Go")]);
		await answers(ann, null);
		assert.match(
			await w.heard(ann, /I decide/u),
			/\[No answer to what you asked: Colour\][\s\S]*neither a yes nor a no/u,
		);
		const [theirs] = await open(bob);
		await w.link.root(async (ctx) => {
			const held = sure(withTicks(await ctx.get(Request, { request: sure(theirs).id }), "respond"));
			await held.decline({}, ctx);
		}, context);
		await w.heard(bob, /I decide/u);
		await w.settled("questions", (all) => all.length === 0);
	});

	it("is answered once, and by those who may write to the agent; others see that it is open", async () => {
		const id = await w.add("Ann", [ask(COLOUR), "Asked.", "Noted."]);
		await w.tell(id, "Go");
		const [asked] = await open(id);
		const mo = await person(server.t, { name: "Mo" }, context);
		await w.share({ kind: "person", person: mo.person }, "viewer");
		const link = await server.t.client(mo, context);
		assert.equal((await asks(id, (held, ctx) => until(held.open, (all) => all.length > 0, ctx), link)).length, 1);
		await assert.rejects(
			asks(id, (held, ctx) => held.answer({ id: sure(asked).id, reply: picks("Red") }, ctx), link),
			/may write to this agent/u,
		);
		await answers(id, picks("Red"));
		await assert.rejects(
			asks(id, (held, ctx) => held.answer({ id: sure(asked).id, reply: picks("Blue") }, ctx)),
			/answered already/u,
		);
		assert.doesNotMatch(await w.heard(id, /Noted/u), /colour\? Blue/u);
	});

	it("keeps what one filled in for that person alone, until it is sent", async () => {
		const id = await w.add("Ann", [ask(TWO), "Asked.", "Noted."]);
		await w.tell(id, "Go");
		const [asked] = await open(id);
		const { id: which } = sure(asked);
		await asks(id, (held, ctx) => held.keep({ id: which, reply: picks("Red", null) }, ctx));
		const drafts = () => asks(id, (held, ctx) => until(held.drafts, () => true, ctx));
		assert.deepEqual(await drafts(), [{ id: which, reply: picks("Red", null) }]);
		await answers(id, picks("Blue", "x"));
		assert.deepEqual(await drafts(), []);
		// What was typed last may come after it.
		await asks(id, (held, ctx) => held.keep({ id: which, reply: picks("Red", null) }, ctx));
		assert.deepEqual(await drafts(), []);
	});
});

/** What an agent does to take back what it asks about `about`. */
const takesBack = (about: string, because: string) =>
	script(
		`return tools.pasevin__kurowire__grid__withdraw_question(${JSON.stringify({ about, because })}).catch((error) => String(error.message));`,
	);
/** What was closed of what agent `id` asked, once something was. */
const closed = (id: SessionId) =>
	asks(id, (held, ctx) => until(held.closed, (all) => all.length > 0, within("a closed question", ctx)));

/** Pi takes a closed one out of its Inbox a moment later. */
const isOutOfInbox = async (id: SessionId) => {
	for (let tries = 0; tries < 30 && (await inbox(id)).length > 0; tries++) {
		await nap(100);
	}
	assert.equal((await inbox(id)).length, 0);
};

describe("a question that ends without an answer", () => {
	it("is taken back by its agent, which is told what is open, and the person sees why", async () => {
		const id = await w.add("Ann", [
			ask(COLOUR),
			"Asked.",
			takesBack("Colours", "x"),
			takesBack("colour", "You said it in the chat: blue."),
			"Taken back.",
		]);
		await w.tell(id, "Go");
		const [asked] = await open(id);
		await asks(id, (held, ctx) => held.keep({ id: sure(asked).id, reply: picks("Red") }, ctx));
		// It stays open whatever is written: only the agent can tell what that means.
		await w.tell(id, "Blue, please");
		await w.heard(id, /Taken back/u);
		assert.match(await w.entriesIn(id), /you ask nothing about Colours that is open. Open are: Colour/u);
		assert.equal((await closed(id))[0]?.closed?.because, "You said it in the chat: blue.");
		await isOutOfInbox(id);
		const facts = await w.settled("questions");
		assert.deepEqual([facts[0]?.waits, facts[0]?.closed], [false, true]);
		await assert.rejects(
			asks(id, (held, ctx) => held.answer({ id: sure(asked).id, reply: picks("Red") }, ctx)),
			/taken back/u,
		);
		// Seen, it is put away, with what was begun.
		await asks(id, (held, ctx) => held.see({ id: sure(asked).id }, ctx));
		await w.settled("questions", (all) => all.length === 0);
		assert.deepEqual(await asks(id, (held, ctx) => until(held.drafts, () => true, ctx)), []);
	});

	it("goes with its agent: dismissed and brought back, it is gone from the card and from Pi's Inbox", async () => {
		const boss = await w.add("Boss", STEPS, { operator: true });
		const id = await w.add("Ann", [ask(COLOUR), "Asked."]);
		await w.tell(id, "Go");
		await open(id);
		assert.equal((await inbox(id)).length, 1);
		await runs(boss, `return grid.dismiss({ agents: ["Ann"] });`);
		await runs(boss, `return grid.bring_back({ agents: ["Ann"] });`);
		assert.match((await closed(id))[0]?.closed?.because ?? "", /away meanwhile/u);
		await isOutOfInbox(id);
		assert.equal((await w.settled("questions", (all) => all.every((one) => one.closed))).length, 1);
	});
});

describe("a task whose taker asks a person", () => {
	const given = async (...bob: string[]) => {
		const lead = await w.add("Lead", [assign([{ to: "Bob", title: "Paint", details: "x" }]), "Given.", "Noted."], {
			operator: true,
		});
		const id = await w.add("Bob", bob);
		await w.tell(lead, "Go");
		return { lead, id };
	};

	it("is open until the agent has read the answer, and is answered by what it says then", async () => {
		const { lead, id } = await given(ask(COLOUR), "I asked which colour.", "Painted blue.");
		await w.heard(id, /I asked/u);
		await nap(1500);
		assert.equal(await stateOf("Paint"), "open");
		await answers(id, picks("Blue"));
		assert.equal((await over("Paint"))?.result, "Painted blue.");
		await w.heard(lead, /Painted blue/u);
	});

	it("is open while a part of it is, and answered by what is said to the last", async () => {
		const { id } = await given(ask(TWO), "Asked.", "Half painted.", "Painted, and called Nemo.");
		await w.heard(id, /Asked/u);
		await answers(id, picks("Red", null));
		await w.heard(id, /Half painted/u);
		await nap(1500);
		assert.equal(await stateOf("Paint"), "open");
		await answers(id, { each: [NOTHING, { picks: [], words: "Nemo" }], all: "" });
		assert.equal((await over("Paint"))?.result, "Painted, and called Nemo.");
	});

	it("is answered without the person where the agent goes on meanwhile", async () => {
		const { id } = await given(ask({ ...COLOUR, meanwhile: "paints it grey" }), "Painted grey.", "Noted.");
		assert.equal((await over("Paint"))?.result, "Painted grey.");
		assert.equal((await w.settled("questions", (all) => all.length === 1))[0]?.waits, false);
		await answers(id, picks("Red"));
		await w.heard(id, /Noted/u);
	});

	it("keeps its own words where another is given meanwhile: the answer is read once that is done", async () => {
		const { id } = await given(ask(COLOUR), "Asked.", sleeps(3), "Swept.", "Painted blue.");
		await w.heard(id, /Asked/u);
		const boss = await w.add("Boss", [assign([{ to: "Bob", title: "Sweep", details: "x" }]), "Given."], {
			operator: true,
		});
		await w.tell(boss, "Go");
		await w.heard(id, /Sweep/u);
		await answers(id, picks("Blue"));
		assert.equal((await over("Sweep"))?.result, "Swept.");
		assert.equal((await over("Paint"))?.result, "Painted blue.");
	});

	it("gets a person's answer though the grid is frozen, and its own once it isn't", async () => {
		const { id } = await given(ask(COLOUR), "Asked.", "Painted blue.");
		await w.heard(id, /Asked/u);
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: true }, ctx));
		await answers(id, picks("Blue"));
		await w.heard(id, /Painted blue/u);
		assert.equal(await stateOf("Paint"), "open");
		await w.as(({ edit }, ctx) => edit.setSettings({ frozen: false }, ctx));
		assert.equal((await over("Paint"))?.result, "Painted blue.");
	});

	it("has an answer that was written down as the server went, once", async () => {
		const { id } = await given(ask(COLOUR), "Asked.", "Painted blue.");
		await w.heard(id, /Asked/u);
		const [asked] = await open(id);
		// As it is between writing it down and saying it.
		await w.asServer(async (ctx) => {
			const store = await ctx.get(AskedStore, {});
			const { id: which, at } = sure(asked);
			await store.answer(
				{ id: which, person: w.owner.person, name: "Ghost", at, reply: picks("Blue"), matter: COLOUR },
				ctx,
			);
		});
		await over("Paint");
		assert.equal((await w.spoken(id)).match(/\[Answer to what you asked/gu)?.length, 1);
	});

	it("ends with what is said as the question is taken back, not with what was said as it was asked", async () => {
		const { id } = await given(ask(COLOUR), "I asked.", takesBack("Colour", "You wrote it."), "Painted blue.");
		await w.heard(id, /I asked/u);
		await w.tell(id, "Blue");
		assert.equal((await over("Paint"))?.result, "Painted blue.");
	});

	it("gets words of its own where the question is taken back in the middle of another one", async () => {
		const { id } = await given(
			ask(COLOUR),
			"I asked.",
			takesBack("Colour", "No longer matters."),
			"Swept.",
			"Painted grey.",
		);
		await w.heard(id, /I asked/u);
		const boss = await w.add("Boss", [assign([{ to: "Bob", title: "Sweep", details: "x" }]), "Given."], {
			operator: true,
		});
		await w.tell(boss, "Go");
		assert.equal((await over("Sweep"))?.result, "Swept.");
		assert.equal((await over("Paint"))?.result, "Painted grey.");
		assert.match(await w.spoken(id), /still waits for your answer: \[Task \w+\] Paint/u);
	});

	it("takes its question along when it is taken back", async () => {
		const { id } = await given(ask(COLOUR), "Asked.");
		await w.heard(id, /Asked/u);
		const [task] = await w.settled("tasks", (all) => all.length > 0);
		await w.as(({ edit }, ctx) => edit.takeBack({ id: sure(task).id }, ctx));
		assert.match((await closed(id))[0]?.closed?.because ?? "", /“Paint”\. It was taken back/u);
		await isOutOfInbox(id);
	});

	it("takes it along when the agent is stopped as it goes on", async () => {
		const { id } = await given(ask(COLOUR), sleeps(30), "Never.");
		await open(id);
		await w.as(({ edit }, ctx) => edit.stop({ ids: [id] }, ctx));
		assert.match((await closed(id))[0]?.closed?.because ?? "", /“Paint”\. The agent was stopped/u);
		await isOutOfInbox(id);
	});
});
