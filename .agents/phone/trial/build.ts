// Makes the trial: one page, one script, one stylesheet, Elanor's fonts. `node .agents/phone/trial/build.ts [folder]`

import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";

const HERE = import.meta.dirname;
const ROOT = join(HERE, "../../..");
const out = process.argv[2] ?? join(homedir(), ".cache/kurowire-phone/site");
const FONTS = ["NiphraSans-latin", "NiphraSans-Italic-latin", "NiphraSerif", "NiphraSerif-Italic", "NiphraMono-latin"];

await mkdir(join(out, "fonts"), { recursive: true });
const { metafile } = await build({
	entryPoints: { app: join(HERE, "main.ts") },
	outdir: out,
	bundle: true,
	minify: true,
	metafile: true,
	format: "esm",
	jsx: "automatic",
	target: "safari26",
	loader: { ".module.css": "local-css", ".woff2": "empty" },
	define: { "process.env.NODE_ENV": '"production"' },
	alias: { "@earendil-works/pi-roam/v1/web": join(HERE, "pi.ts") },
	nodePaths: [join(ROOT, "node_modules")],
	logLevel: "warning",
});
for (const font of FONTS) {
	await copyFile(
		join(ROOT, `node_modules/@earendil-works/elanor-fonts/files/${font}.woff2`),
		join(out, `fonts/${font}.woff2`),
	);
}
const face = (family: string, file: string, style: string) =>
	`@font-face{font-family:"${family}";src:url(fonts/${file}.woff2) format("woff2");font-weight:300 700;font-style:${style};font-display:swap}`;
const faces = [
	face("Niphra Sans", "NiphraSans-latin", "normal"),
	face("Niphra Sans", "NiphraSans-Italic-latin", "italic"),
	face("Niphra Serif", "NiphraSerif", "normal"),
	face("Niphra Serif", "NiphraSerif-Italic", "italic"),
	face("Niphra Mono", "NiphraMono-latin", "normal"),
].join("");
await writeFile(join(out, "app.css"), faces + (await readFile(join(out, "app.css"), "utf8")));
for (const page of ["trial.html", "handover.html"]) {
	await copyFile(join(HERE, page), join(out, page));
}
// Inside Radius's page: as that is, and as it would be if it asked to be told of the keyboard, as Pi's own page does.
const framed = await readFile(join(HERE, "framed.html"), "utf8");
await writeFile(join(out, "radius.html"), framed);
await writeFile(
	join(out, "radius-told.html"),
	framed
		.replace("initial-scale=1", "initial-scale=1, interactive-widget=resizes-content")
		.replace('["shared"]', '["shared", "told"]'),
);
await writeFile(
	join(out, "manifest.webmanifest"),
	JSON.stringify({
		name: "Kurowire on the phone",
		short_name: "Kurowire",
		start_url: "trial.html",
		display: "standalone",
		background_color: "#0e141d",
		theme_color: "#0e141d",
	}),
);
for (const [file, { bytes }] of Object.entries(metafile.outputs)) {
	console.log(`${file.split("/").at(-1)} ${Math.round(bytes / 1024)} KB`);
}
