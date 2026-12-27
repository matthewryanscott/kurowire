// Passes visits on to our Umami, and tries again when it can't be reached. The Caddyfile has already written what each one
// says. It runs beside Caddy, in the same machine, and only Caddy can ask it for anything.
import { createServer, type IncomingMessage } from "node:http";
import { request } from "node:https";
import { text } from "node:stream/consumers";
import { rootCertificates } from "node:tls";
import { fileURLToPath } from "node:url";

/** A visit. The address and browser are for Umami to tell visitors apart, so it is kept in memory only, never on disk. */
export type Visit = Readonly<{ body: string; address: string; browser: string }>;
/** What came of a try. One that was refused would be refused again. */
export type Outcome = "stored" | "refused" | "unreachable";
type Deliver = (visit: Visit) => Promise<Outcome>;

/** Seconds before each new try: about nine minutes in all. */
const PAUSES = [5, 15, 30, 60, 120, 300].map((seconds) => seconds * 1000);
/** So a long outage can't fill the memory. */
const MOST = 500;
const PATIENCE = 3500;

const pause = (time: number) =>
	new Promise<void>((resolve) => {
		setTimeout(resolve, time).unref();
	});

/** Takes visits and says whether there was room for one. What it tells `say` has nothing of the visitor in it. */
export function collector(deliver: Deliver, say: (what: string) => void, pauses = PAUSES, most = MOST) {
	let waiting = 0;
	const keepTrying = async (visit: Visit) => {
		let outcome = await deliver(visit);
		for (const time of pauses) {
			if (outcome !== "unreachable") {
				break;
			}
			await pause(time);
			outcome = await deliver(visit);
		}
		if (outcome !== "stored") {
			say(`a visit was lost: ${outcome}`);
		}
	};
	return (visit: Visit): boolean => {
		if (waiting >= most) {
			say("a visit was lost: too many are waiting");
			return false;
		}
		waiting += 1;
		const done = () => {
			waiting -= 1;
		};
		keepTrying(visit).then(done, done);
		return true;
	};
}

/** Sends to Umami's intake. `certificate` is the intake's own, for when it is reached without a public name. */
export function toUmami(url: string, key: string, certificate?: string): Deliver {
	const ca = certificate === undefined ? [...rootCertificates] : [...rootCertificates, certificate];
	return ({ body, address, browser }) =>
		new Promise((resolve) => {
			const headers = {
				"Content-Type": "application/json",
				"Content-Length": Buffer.byteLength(body),
				"User-Agent": browser,
				"X-Visitor-IP": address,
				"X-Collector-Key": key,
			};
			const signal = AbortSignal.timeout(PATIENCE);
			const sent = request(new URL("/events", url), { method: "POST", ca, headers, signal }, (answer) => {
				const status = answer.statusCode ?? 0;
				answer.resume();
				if (status >= 200 && status < 300) {
					resolve("stored");
				} else {
					resolve(status >= 500 || status === 429 ? "unreachable" : "refused");
				}
			});
			sent.on("error", () => resolve("unreachable"));
			sent.end(body);
		});
}

const header = (from: IncomingMessage, name: string) => String(from.headers[name] ?? "");

function start() {
	const { INSIGHTS_URL: url, INSIGHTS_KEY: key, INSIGHTS_CA: certificate } = process.env;
	const say = (what: string) => process.stdout.write(`insights: ${what}\n`);
	const deliver: Deliver =
		url === undefined || key === undefined ? () => Promise.resolve("refused") : toUmami(url, key, certificate);
	const take = collector(deliver, say);
	createServer(async (asked, answer) => {
		const body = await text(asked).catch(() => "");
		const taken = take({ body, address: header(asked, "x-visitor-ip"), browser: header(asked, "user-agent") });
		answer.writeHead(taken ? 204 : 503).end();
	}).listen(8081, "127.0.0.1");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	start();
}
