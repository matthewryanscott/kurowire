// A Pi of its own with Kurowire as it is in this folder, to hold in the hand: a small harbour's grid to walk about in, or a
// large one that `verify speed` made. Nothing of the person's own Pi is touched. From the repository's root:
//
//   node --disable-warning=ExperimentalWarning --import @earendil-works/pi-roam/v1/testing/register .agents/phone/pi.ts [port] [seed]
//
// `/` signs the page in and goes to the grid. Give the port to a phone by a private port forward of Pi's, never a public one:
// whoever opens it may do in it what an owner may. On the port after it stands the copy of Radius's page beside this file, where
// there is one: `?pi=http://localhost:<port>`.
import { existsSync, readFileSync } from "node:fs";
import { createServer, type IncomingMessage, request } from "node:http";
import { connect } from "node:net";
import {
	BACKGROUND_CONTEXT as context,
	type SessionId,
	SIGN_IN_STORAGE,
	ThingsList,
	until,
	withTicks,
} from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { type SessionDefaultsId, SessionDefaultsKind } from "@earendil-works/pi-roam/v1/sessions";
import { ids, targetPath, testModelProvider, testServer } from "@earendil-works/pi-roam/v1/testing";
import { inTurn } from "../../lists.ts";
import { sure } from "../../sure.ts";
import { pluginCopy, world } from "../../test/kit.ts";
import { loaded, talking } from "../../test/speed.ts";
import { ASK, answer, filesFor, job, ON, PLAN } from "../../test/speed-model.ts";

const [given = "4501", seed] = process.argv.slice(2);
const port = Number(given);

/** Where a Pi is, and what a page needs to be its owner's. */
interface Open {
	readonly port: number;
	readonly path: string;
	readonly token: string;
}

const NOTES = [
	[
		"Roadmap",
		"# Roadmap\n\n- [x] New timetable\n- [ ] Late boats\n- [ ] Signs at the pier\n\nWhat isn't here can wait.",
	],
	["Signs", `# Signs\n\n${answer(5)}`],
	["Times", `# Times\n\n${answer(8)}`],
] as const;
/** What lies in a group as one uses it: tasks, short words, some of them tinted, and one nobody has written in yet. */
const NEXT: readonly (readonly [title: string, text: string, tint?: "pink" | "teal"])[] = [
	[
		"Late trains",
		"# Late trains\n\n- [x] Ask the railway\n- [ ] 23:36 from the city\n- [ ] The night train on Fridays\n\nTwo minutes decide.",
	],
	[
		"What the crew says about the signs",
		"Readable from forty metres, in the rain too. At both piers the lamp hangs above them.",
		"pink",
	],
	["Lamps", "Seven to change before the winter. Berth three first: it is dark there from four o'clock on."],
	[
		"Tickets",
		"# Tickets\n\nOne ticket is good until the last boat is in. Children go free with whoever carries them.",
		"teal",
	],
	["Ideas for the spring", ""],
];
const CELL = [
	["Sol", "Researcher"],
	["Wren", "Reviewer"],
	["Ida", "Tester"],
] as const;

/**
 * A dozen agents in two sectors, a cell, notes and a group. One asks something, one goes by a plan, and each answers whatever
 * one writes, at the pace of a real one.
 */
async function small(): Promise<Open> {
	const t = await testServer({ plugins: [await pluginCopy()], shipped: [await talking()], idleMs: 60_000 }, context);
	const w = await world(t, { name: "Harbour", files: filesFor() });
	const provider = await testModelProvider(
		t,
		{ workspace: w.home, by: w.owner, script: ["TALK"], name: "Demo" },
		context,
	);
	const model = { provider, model: ids.model("faux-slow"), thinking: "off" as const };
	// Whoever one spawns there by hand answers, too.
	await w.link.root(async (ctx) => {
		const kind = SessionDefaultsKind.name;
		const { list } = await ctx.get(ThingsList, { workspace: w.home, kind, from: "here" });
		const { rows } = await until(list, (all) => all.rows.length > 0, ctx);
		const defaults = sure(rows[0]).thing as SessionDefaultsId;
		const held = await ctx.get(SessionDefaultsKind.contract, { workspace: w.home, thing: defaults });
		await sure(withTicks(held, "edit")).setFields({ model }, ctx);
	}, context);
	type More = Omit<Parameters<Parameters<Parameters<typeof w.as>[0]>[0]["edit"]["addAgent"]>[0], "name" | "model">;
	const add = (who: string, more: More) =>
		w.as(async ({ edit }, ctx) => (await edit.addAgent({ name: who, model, ...more }, ctx)).id);
	const mira = await add("Mira", { role: "Operator", operator: true, x: 520, y: 0, h: 340 });
	const linkTo = [mira as string];
	const tomas = await add("Tomas", { role: "Backend engineer", x: 0, y: 460, linkTo });
	const okoro = await add("Okoro", { role: "Tester", x: 520, y: 460, linkTo });
	const lune = await add("Lune", { role: "Designer", x: 1040, y: 460, linkTo });
	const pia = await add("Pia", { role: "Writer", x: 0, y: 1080 });
	const goal = "Keep the ferries' times right through the night";
	const cell = await w.as(({ edit }, ctx) =>
		edit.makeCell({ name: "Night watch", members: [], x: 1040, y: 0, goal, spawner: mira }, ctx),
	);
	const crew: SessionId[] = [];
	await inTurn(CELL, async ([who, role]) => {
		crew.push(await add(who, { role, cell: cell.id }));
	});
	const notes: string[] = [];
	await inTurn(NOTES, async ([title, text]) => {
		const at = { x: 520 + notes.length * 420, y: 1080, w: 340, h: 300 };
		notes.push((await w.as(({ edit }, ctx) => edit.addNote({ name: title, text, ...at }, ctx))).id);
	});
	const next: string[] = [];
	await inTurn(NEXT, async ([title, text, tint]) => {
		const at = { x: next.length * 420, y: 1660, w: 340, h: 300, ...(tint === undefined ? {} : { tint }) };
		next.push((await w.as(({ edit }, ctx) => edit.addNote({ name: title, text, ...at }, ctx))).id);
	});
	await w.as(async ({ edit }, ctx) => {
		await edit.groupNotes({ notes: notes.slice(1), name: "Reference" }, ctx);
		await edit.groupNotes({ notes: next, name: "What comes next" }, ctx);
		await edit.openSector({ name: "Night boats", kind: "shared" }, ctx);
	});
	const sector = (await w.settled("sectors", (all) => all.length > 1)).at(-1)?.id ?? "core";
	await add("Rafa", { role: "Builder", sector, x: 0, y: 0 });
	await add("Noa", { role: "Tester", sector, x: 520, y: 0 });
	const jobs: readonly (readonly [SessionId, string])[] = [
		[mira, job(1, 1)],
		[okoro, ASK],
		[lune, PLAN],
		[pia, job(4, 2)],
		...crew.slice(0, 2).map((id, n) => [id, job(6 + n, 1)] as const),
		[tomas, ON],
	];
	await inTurn(jobs, ([id, text]) => w.tell(id, text));
	const { person, name } = w.owner;
	const { token } = await t.host.root(
		async (ctx) =>
			(await ctx.get(SignIns, {})).issue(
				{ person, name, provider: "test", subject: person, label: "phone", kind: "browser" },
				ctx,
			),
		context,
	);
	const path = targetPath([w.pi, w.home], { kind: "thing", workspace: w.home, thing: w.grid });
	return { port: t.port, path, token };
}

async function large(folder: string): Promise<Open> {
	const { t, address, signedIn } = await loaded(folder);
	return { port: t.port, path: new URL(address).pathname, token: signedIn[SIGN_IN_STORAGE] ?? "" };
}

const pi = seed === undefined ? await small() : await large(seed);
const inner = `127.0.0.1:${pi.port}`;
const HERE = /^(?:localhost|127\.)/u;
const START = /^\/(?:start)?$/u;

/** What a forward adds, by which Pi would take it for asked by a stranger. */
const FORWARDED = /^(?:x-)?forwarded/u;
/** Pi answers only to a name it knows: what is asked of another one comes to it as asked of itself. */
const headersOf = ({ headers }: IncomingMessage) => ({
	...Object.fromEntries(Object.entries(headers).filter(([name]) => !FORWARDED.test(name))),
	host: inner,
	...(headers.origin === undefined ? {} : { origin: `http://${inner}` }),
	...(headers.referer === undefined ? {} : { referer: `http://${inner}/` }),
});
/** What Pi says a page may load, of the name it was asked by; and it may stand in the copy of Radius's page. */
function policyFor(policy: string, { headers }: IncomingMessage): string {
	// Behind a forward the host is always this machine's own: the page's name stands beside it.
	const host = String(headers["x-forwarded-host"] ?? headers.host ?? "");
	const [socket, page] = HERE.test(host) ? ["ws", "http"] : ["wss", "https"];
	return policy
		.replace("frame-ancestors 'none'", "frame-ancestors *")
		.replaceAll(`ws://${inner}`, `${socket}://${host}`)
		.replaceAll(`http://${inner}`, `${page}://${host}`);
}
const start = `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><title>Kurowire</title>
<script>localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(pi.token)}); location.replace(${JSON.stringify(pi.path)});</script>`;

const server = createServer((asked, answered) => {
	const { url: path = "/", method } = asked;
	if (START.test(path)) {
		answered.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
		answered.end(start);
		return;
	}
	const on = request({ host: "127.0.0.1", port: pi.port, path, method, headers: headersOf(asked) }, (back) => {
		const { "x-frame-options": _framed, "content-security-policy": policy, ...headers } = back.headers;
		answered.writeHead(back.statusCode ?? 502, {
			...headers,
			...(typeof policy === "string" ? { "content-security-policy": policyFor(policy, asked) } : {}),
		});
		back.pipe(answered);
	});
	on.on("error", () => answered.writeHead(502).end());
	asked.pipe(on);
});
server.on("upgrade", (asked, socket, head) => {
	const on = connect(pi.port, "127.0.0.1", () => {
		const headers = Object.entries(headersOf(asked)).map(([name, value]) => `${name}: ${value}`);
		on.write(`${asked.method} ${asked.url} HTTP/1.1\r\n${headers.join("\r\n")}\r\n\r\n`);
		on.write(head);
		socket.pipe(on).pipe(socket);
	});
	on.on("error", () => socket.destroy());
	socket.on("error", () => on.destroy());
});
const around = process.env.AROUND ?? new URL("radius-replica.html", import.meta.url);
if (existsSync(around)) {
	createServer((_asked, answered) => {
		answered.writeHead(200, { "content-type": "text/html; charset=utf-8" });
		answered.end(readFileSync(around));
	}).listen(port + 1, "127.0.0.1");
}
server.listen(port, "127.0.0.1", () => console.log(`Ready: http://localhost:${port}`));
