// Radius's page around a Pi, for a browser nobody can tell what to leave out: the simulated iPhone. A Pi for tests lets nobody
// frame it, so it is passed on without that one line.

import { readFile } from "node:fs/promises";
import { createServer, type IncomingHttpHeaders, request, type Server } from "node:http";
import { connect } from "node:net";
import { join } from "node:path";

const PORTS = { page: 4396, pi: 4397 };

const heard = (server: Server, port: number): Promise<void> =>
	new Promise((done, fail) => {
		server.once("error", fail);
		server.listen(port, "127.0.0.1", done);
	});

/** Gives them out; answers the address to open, and how to end it. */
export async function around(address: string): Promise<{ readonly address: string; readonly close: () => void }> {
	const pi = new URL(address);
	const shell = await readFile(join(import.meta.dirname, "../radius-replica.html"));
	const page = createServer((_asked, answer) => {
		answer.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(shell);
	});
	/** As if it came from the Pi's own address. */
	const asIts = (headers: IncomingHttpHeaders): IncomingHttpHeaders => ({
		...headers,
		host: pi.host,
		...(headers.origin === undefined ? {} : { origin: pi.origin }),
	});
	const passed = createServer((asked, answer) => {
		const { method, url = "/", headers } = asked;
		const on = request(new URL(url, pi.origin), { method, headers: asIts(headers) }, (its) => {
			const { "x-frame-options": _nobody, ...others } = its.headers;
			const policy = String(others["content-security-policy"] ?? "");
			if (policy !== "") {
				others["content-security-policy"] = policy.replace("frame-ancestors 'none'", "frame-ancestors *");
			}
			answer.writeHead(its.statusCode ?? 502, others);
			its.pipe(answer);
		});
		on.on("error", () => answer.destroy());
		asked.pipe(on);
	});
	passed.on("upgrade", ({ method, url, headers }, socket, begun) => {
		const line = connect(Number(pi.port), pi.hostname, () => {
			const all = Object.entries(asIts(headers)).flatMap(([name, value]) =>
				[value].flat().map((one) => `${name}: ${one}`),
			);
			line.write(`${method} ${url} HTTP/1.1\r\n${all.join("\r\n")}\r\n\r\n`);
			line.write(begun);
			line.pipe(socket).pipe(line);
		});
		for (const [one, other] of [
			[line, socket],
			[socket, line],
		] as const) {
			one.on("error", () => other.destroy());
		}
	});
	await heard(page, PORTS.page);
	await heard(passed, PORTS.pi);
	const inside = new URL(`${pi.pathname}${pi.search}${pi.hash}`, `http://localhost:${PORTS.pi}`);
	return {
		address: `http://localhost:${PORTS.page}/?pi=${encodeURIComponent(inside.href)}`,
		close: () => {
			for (const server of [page, passed]) {
				server.close();
				server.closeAllConnections();
			}
		},
	};
}
