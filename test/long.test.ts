// A role in a long session: what the model is sent after its conversation was cut short, and after a handoff. No page.
import assert from "node:assert/strict";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { setTimeout as nap } from "node:timers/promises";
import { BACKGROUND_CONTEXT as context, type SessionId, until, withTicks } from "@earendil-works/pi-roam/v1";
import { AgentConversation } from "@earendil-works/pi-roam/v1/sessions";
import { ROOT_CONVERSATION, TEST_MODEL_PROVIDER, within } from "@earendil-works/pi-roam/v1/testing";
import { sure } from "../sure.ts";
import { call, kurowireServer, sessionThing, type World, world } from "./kit.ts";
import "./proof.ts";
import { stepsIn } from "./steps.ts";

/** What has the scripted model hand off. */
const HAND_OFF = "Hand off now";

/** The scripted models, writing down each request they get, and handing off once they are told to. */
async function writingModels(): Promise<{ folder: string; requests: () => Promise<Request[]> }> {
	const folder = await mkdtemp(join(tmpdir(), "kurowire-model-"));
	await cp(TEST_MODEL_PROVIDER, folder, { recursive: true });
	const [worker, log] = [join(folder, "worker.ts"), join(folder, "requests.jsonl")];
	const code = await readFile(worker, "utf8");
	const handoff = JSON.stringify(call("handoff", { text: "Go on from here." }));
	const first = "const script = JSON.parse(";
	assert.ok(code.includes(first), "the test model provider changed");
	const patched = code.replace(
		first,
		`appendFileSync(${JSON.stringify(log)}, \`\${JSON.stringify(context.messages)}\\n\`);
			if (JSON.stringify(context.messages.at(-1)).includes(${JSON.stringify(HAND_OFF)})) {
				faux.setResponses([answerOf(${handoff})]);
				return faux.provider.streamSimple(model, context, options);
			}
			${first}`,
	);
	await writeFile(worker, `import { appendFileSync } from "node:fs";\n${patched}`);
	const requests = async () =>
		(await readFile(log, "utf8").catch(() => ""))
			.split("\n")
			.filter((line) => line !== "")
			.map((line) => JSON.parse(line) as Request);
	return { folder, requests };
}
type Request = readonly { readonly role: string }[];

describe("a role in a long session", () => {
	let models: Awaited<ReturnType<typeof writingModels>>;
	let server: Awaited<ReturnType<typeof kurowireServer>>;
	let w: World;
	let ann: SessionId;
	const { isAtWork } = stepsIn(() => w);
	before(async () => {
		models = await writingModels();
		server = await kurowireServer({ provider: models.folder });
		w = await world(server.t);
		ann = await w.add("Ann", ["Noted."], { role: "Poet", brief: OLD });
		// Nothing of what was said is kept but in short, so that there is something to cut each time.
		await w.link.root(async (ctx) => {
			const thing = await sessionThing(ann, ctx);
			const conversation = sure(await until(sure(thing.main), (key) => key !== null, within("its main", ctx)));
			const compaction = { keepRecentTokens: 0 };
			await sure(withTicks(thing, "configure")).setCompaction({ conversation, compaction }, ctx);
		}, context);
	});
	after(async () => {
		await w?.close();
		await server?.close();
		await rm(models.folder, { recursive: true, force: true });
	});
	const [OLD, NEW] = ["Rhyme all of it, always.", "Never rhyme again, and say so."];
	let said = 0;
	/** Says something to Ann, and waits for the answer; what her model was sent for it. */
	const asks = async (words: string): Promise<string> => {
		said += 1;
		const mark = `(${said})`;
		// What changed of the system prompt since comes after it.
		const isIt = (messages: Request) =>
			JSON.stringify(messages.findLast(({ role }) => role === "user")).includes(mark);
		await w.tell(ann, `${words} ${mark}`);
		for (let tries = 0; tries < 400; tries++) {
			const sent = (await models.requests()).find(isIt);
			if (sent !== undefined) {
				while (await isAtWork(ann)) {
					await nap(50);
				}
				return JSON.stringify(sent);
			}
			await nap(50);
		}
		throw new Error(`her model was never sent: ${words}`);
	};
	const compacts = () =>
		w.link.root(async (ctx) => {
			const conversation = await ctx.get(AgentConversation, { session: ann, conversation: ROOT_CONVERSATION });
			await sure(withTicks(conversation, "configure")).compact({}, ctx);
		}, context);
	const times = (text: string, words: string) => text.split(words).length - 1;

	it("stands in every request whole and once, however often the conversation was cut short, and after a handoff", async () => {
		assert.equal(times(await asks("Begin"), OLD), 1);
		for (const round of ["Second", "Third", "Fourth"]) {
			await compacts();
			const sent = await asks(round);
			assert.equal(times(sent, OLD), 1, round);
			assert.equal(times(sent, "Begin ("), 0, "what was said is cut short");
		}
		await asks(HAND_OFF);
		const sent = await asks("After it");
		assert.deepEqual([times(sent, OLD), times(sent, "Fourth (")], [1, 0]);
	});

	it("is the new one alone once it was changed and the conversation was cut short after that", async () => {
		await w.as(({ edit }, ctx) => edit.updateAgent({ id: ann, brief: NEW }, ctx));
		assert.equal(times(await asks("Changed"), NEW), 1);
		await compacts();
		const sent = await asks("Then");
		assert.deepEqual([times(sent, NEW), times(sent, OLD)], [1, 0]);
	});
});
