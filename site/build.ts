// Writes what the site serves from src/: index.html and concepts.html, the same pages as Markdown (.md), their style, llms.txt,
// 404.html, robots.txt and sitemap.xml. The product's name and address stand in brand.json alone, its version in the plugin's
// package.json, and what the film is called and how long it takes in film.json.
//
//   cd site && node build.ts
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { sure } from "../sure.ts";
import { type Brand, type Film, factsOf } from "./build/facts.ts";
import { markdown } from "./build/markdown.ts";
import { character } from "./src/character.ts";

const read = (path: string) => readFileSync(path, "utf8");
const brand: Brand = JSON.parse(read("brand.json"));
const { version }: { readonly version: string } = JSON.parse(read("../package.json"));
const reel: { readonly title: string; readonly words: string; readonly note?: string; readonly seconds: number } =
	JSON.parse(read("film.json"));
const [minutes, seconds] = [Math.floor(reel.seconds / 60), reel.seconds % 60];
const today = new Date().toISOString().slice(0, 10);

/** What stands in the templates as {{name}}, {{url}} and so on. */
const WORDS: Readonly<Record<string, string>> = {
	...brand,
	version,
	film: reel.words,
	note: reel.note ? `${reel.note} ` : "",
	seconds: String(reel.seconds),
	length: `${minutes}:${String(seconds).padStart(2, "0")}`,
	kuro: character(),
	thinks: character("kuro neon").replace("data-kuro", 'data-kuro="thinks"'),
};
/** `template` with its words in it, `more` of them for this one. What is none of them stays as it is. */
function filled(template: string, more: Readonly<Record<string, string>> = {}): string {
	const words = { ...WORDS, ...more };
	return template.replaceAll(/\{\{(?<word>\w+)\}\}/gu, (all, word: string) => words[word] ?? all);
}

/** What both pages have around them. */
const AROUND = { nav: read("src/nav.tmpl").trim(), foot: read("src/foot.tmpl").trim() };
/** The page at `path`; `home`: how one gets from there to the first one. */
const pageOf = (path: string, home: string) => filled(filled(read(path), AROUND), { home });
const page = pageOf("src/page.tmpl", "");
const concepts = pageOf("src/concepts.tmpl", "/");
const film: Film = {
	name: reel.title,
	description: reel.words,
	thumbnailUrl: `${brand.url}assets/promo.webp`,
	contentUrl: `${brand.url}assets/promo.mp4`,
	uploadDate: `${today}T00:00:00Z`,
	duration: `PT${minutes}M${seconds}S`,
};
const facts = JSON.stringify(factsOf(page, brand, version, film)).replaceAll("<", "\\u003c");

// Browsers keep films and pictures for a day: each has its content in its address, so a new one is never the old one.
const stamp = (path: string) => createHash("sha256").update(readFileSync(path)).digest("hex").slice(0, 10);
const stamped = (html: string) =>
	html.replaceAll(
		/(?<!https?:\/\/[\w.-]+\/)\b(?<path>(?:assets|press)\/[\w./-]+\.\w+)"/gu,
		(_all, path: string) => `${path}?v=${stamp(path)}"`,
	);
writeFileSync("index.html", stamped(filled(page, { data: facts })));
writeFileSync("concepts.html", stamped(concepts));

/** The parts of its style. Of two rules that count the same the later one holds, so their order matters. */
const STYLE = [
	"page",
	"film",
	"cinema",
	"wire",
	"kuro",
	"hero",
	"sections",
	"hand",
	"turn",
	"moves",
	"looks",
	"why",
	"stage",
	"questions",
	"start",
	"concepts",
	"lost",
	"still",
];
writeFileSync("style.css", STYLE.map((part) => read(`src/style/${part}.css`)).join("\n"));

const BODY = /<body>(?<body>[\s\S]*)<\/body>/u;
/** What only helps who sees the page: the way past its menu, and the tags with a logo. */
const UNSAID = /<a class="skip"[\s\S]*?<\/a>|<p class="tag">[\s\S]*?<\/p>/gu;
/** What stands on `html`, as Markdown. */
const plain = (html: string) => markdown(sure(BODY.exec(html)?.groups?.body).replaceAll(UNSAID, ""), brand.url);
writeFileSync(
	"index.md",
	`> ${brand.name}, a plugin for Pi Roam. This is ${brand.url} as Markdown. For facts and install commands, see ${brand.url}llms.txt.\n\n${plain(page)}\n`,
);
writeFileSync(
	"concepts.md",
	`> The concepts of ${brand.name}, a plugin for Pi Roam. This is ${brand.url}concepts as Markdown. The documentation has a page for each: ${brand.url}docs/llms.txt.\n\n${plain(concepts)}\n`,
);
writeFileSync("llms.txt", filled(read("src/llms.txt")));
writeFileSync(
	"404.html",
	filled(read("src/404.tmpl"), { kuro: character().replace("data-kuro", 'data-mood="awake"') }),
);
writeFileSync(
	"robots.txt",
	`# For AI agents: ${brand.url}llms.txt\nUser-agent: *\nAllow: /\n\nSitemap: ${brand.url}sitemap.xml\nSitemap: ${brand.url}docs/sitemap.xml\n`,
);
writeFileSync(
	"sitemap.xml",
	`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:video="http://www.google.com/schemas/sitemap-video/1.1">
	<url>
		<loc>${brand.url}</loc>
		<lastmod>${today}</lastmod>
		<video:video>
			<video:thumbnail_loc>${film.thumbnailUrl}</video:thumbnail_loc>
			<video:title>${film.name}</video:title>
			<video:description>${film.description}</video:description>
			<video:content_loc>${film.contentUrl}</video:content_loc>
			<video:duration>${reel.seconds}</video:duration>
			<video:publication_date>${today}</video:publication_date>
		</video:video>
	</url>
	<url>
		<loc>${brand.url}concepts</loc>
		<lastmod>${today}</lastmod>
	</url>
</urlset>
`,
);
console.log(
	`index.html, concepts.html, both as .md, style.css, llms.txt, 404.html, robots.txt, sitemap.xml: ${brand.name} ${version}`,
);
