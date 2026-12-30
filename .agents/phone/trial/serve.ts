// Gives the trial out, and writes down what a phone measured. `node .agents/phone/trial/serve.ts [port] [folder]`
//
// It listens on this Mac alone: a phone reaches it by Pi's port forward.

import { appendFile, mkdir, readFile, stat } from "node:fs/promises";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, join, normalize } from "node:path";
import { brotliCompressSync } from "node:zlib";

const port = Number(process.argv[2] ?? 4390);
const folder = process.argv[3] ?? join(homedir(), ".cache/kurowire-phone/site");
const measured = join(folder, "../measured.jsonl");
const TYPES: Readonly<Record<string, string>> = {
	".html": "text/html; charset=utf-8",
	".js": "text/javascript; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".webmanifest": "application/manifest+json",
	".woff2": "font/woff2",
	".webp": "image/webp",
	".png": "image/png",
	".svg": "image/svg+xml",
	".mp4": "video/mp4",
};
/** What was packed once stays so until its file changes: packing takes a second. */
const packed = new Map<string, { readonly at: number; readonly file: Buffer }>();
async function pack(path: string): Promise<Buffer> {
	const { mtimeMs: at } = await stat(path);
	const known = packed.get(path);
	if (known?.at === at) {
		return known.file;
	}
	const file = brotliCompressSync(await readFile(path));
	packed.set(path, { at, file });
	return file;
}
/** What a phone may send at most, in letters. */
const MOST = 200_000;

createServer(async (request, response) => {
	const { pathname } = new URL(request.url ?? "/", "http://here");
	if (request.method === "POST" && pathname === "/measured") {
		let text = "";
		for await (const part of request.setEncoding("utf8")) {
			text += part;
			if (text.length > MOST) {
				response.writeHead(413).end();
				return;
			}
		}
		await mkdir(join(measured, ".."), { recursive: true });
		await appendFile(measured, `${JSON.stringify({ when: new Date().toISOString(), all: text })}\n`);
		response.writeHead(204).end();
		return;
	}
	const path = normalize(pathname.endsWith("/") ? `${pathname}index.html` : pathname);
	const type = TYPES[extname(path)];
	try {
		if (path.includes("..") || type === undefined) {
			throw new Error("not here");
		}
		const packs = /text|manifest|svg/u.test(type) && String(request.headers["accept-encoding"]).includes("br");
		const file = await (packs ? pack(join(folder, path)) : readFile(join(folder, path)));
		response.writeHead(200, {
			"content-type": type,
			"cache-control": path.startsWith("/fonts/") ? "max-age=604800" : "no-cache",
			...(packs ? { "content-encoding": "br" } : {}),
		});
		response.end(file);
	} catch {
		response.writeHead(404, { "content-type": "text/plain" }).end("Not here");
	}
}).listen(port, "127.0.0.1", () => console.log(`http://localhost:${port}/ from ${folder}`));
