// The documentation at www.kurowire.com/docs: the pages in ../../docs, in the website's colours and fonts. All of it is
// plain files. Nothing is sent anywhere and nothing comes from elsewhere: no analytics, no font from others, no chat.
import { readdirSync, readFileSync } from "node:fs";
import { basename } from "node:path";
import { defineConfig } from "blume";
import { type ContentSource, custom, filesystem } from "blume/sources";

const PAGES = "../../docs";
const REPO = "https://github.com/pasevin/kurowire";

/** The changelog's page is the repository's own file, so nobody writes it twice. */
const changelog: ContentSource = {
	name: "changelog",
	staged: true,
	load: async () => {
		const text = readFileSync("../../CHANGELOG.md", "utf8").replace("# Changelog\n", "");
		// `## [0.15.0]` is a link that leads nowhere to Markdown: there it is the version alone.
		const body = text.replaceAll(/^## \[(?<version>[^\]]+)\]/gmu, "## $<version>");
		const data = { title: "Changelog", description: "What changed in each version of Kurowire, the newest first." };
		const head = Object.entries(data).map(([key, value]) => `${key}: ${JSON.stringify(value)}`);
		return {
			diagnostics: [],
			entries: [
				{
					ref: "changelog.md",
					data,
					body: { format: "md", text: body },
					raw: `---\n${head.join("\n")}\n---\n\n${body}`,
				},
			],
		};
	},
};

const DRAFT = /^draft: true$/mu;
const DATE = /^date: (?<date>.+)$/mu;
const dateOf = (text: string) => DATE.exec(text)?.groups?.date ?? "";

/** An article is there once its `draft: true` is taken out; `--preview` shows drafts too. The newest is first. */
const articles = readdirSync(`${PAGES}/articles`)
	.map((file) => ({ name: basename(file, ".md"), text: readFileSync(`${PAGES}/articles/${file}`, "utf8") }))
	.filter(({ text }) => process.argv.includes("--preview") || !DRAFT.test(text))
	.toSorted((one, other) => dateOf(other.text).localeCompare(dateOf(one.text)))
	.map(({ name }) => `/articles/${name}`);

/** The pages, as one reads them. */
const sidebar = [
	{ label: "Start", items: ["/", "/why", "/install", "/first-grid", "/words", "/faq"] },
	{ label: "On the grid", items: ["/grid", "/cards", "/keys", "/phone", "/sidebar", "/themes", "/settings"] },
	{ label: "Agents", items: ["/agents", "/roles", "/operators", "/tasks", "/cells", "/protocols", "/daemons"] },
	{ label: "Work together", items: ["/questions", "/notes", "/sectors", "/background", "/guardrails"] },
	{ label: "Reference", items: ["/features", "/tools", "/limits", "/how-it-is-built", "/changelog"] },
	...(articles.length === 0 ? [] : [{ label: "Articles", items: articles }]),
];
/** guide.md only says where its parts are now, for links from before. */
const LEFT_OUT = "guide.md";
const listed = new Set([
	"index.md",
	LEFT_OUT,
	...sidebar.flatMap(({ items }) => items.map((path) => `${path.slice(1)}.md`)),
]);
const unlisted = readdirSync(PAGES).filter((file) => file.endsWith(".md") && !listed.has(file));
if (unlisted.length > 0) {
	throw new Error(
		`Nobody finds a page the sidebar lacks. Add it in site/docs/blume.config.ts: ${unlisted.join(", ")}`,
	);
}

const font = (name: string, file: string) => ({ name, variants: [{ src: `../fonts/${file}.woff2` }] }) as const;

export default defineConfig({
	title: "Kurowire",
	description:
		"Documentation of Kurowire, a plugin for Pi Roam: an infinite grid where many AI agents run side by side.",
	logo: { image: "/mark.svg", text: "Kurowire" },
	content: {
		sources: [filesystem({ root: PAGES, exclude: [LEFT_OUT] }), custom(changelog)],
	},
	navigation: { sidebar },
	theme: {
		accent: "#35dcff",
		background: "#05070b",
		mode: "dark",
		// The website is dark, and so are its docs.
		toggle: false,
		radius: "none",
		fonts: {
			display: font("Dela Gothic One", "dela"),
			body: font("Saira", "saira"),
			mono: font("Geist Mono", "geist-mono"),
		},
	},
	footer: {
		links: [
			{ label: "Website", href: "https://www.kurowire.com/" },
			{ label: "GitHub", href: REPO },
			{ label: "For AI agents", href: "/llms.txt" },
		],
	},
	github: { owner: "pasevin", repo: "kurowire", branch: "main", dir: "site/docs" },
	// Its answers would go to an analytics service, and there is none.
	feedback: false,
	ai: { openInChat: false },
	agents: {
		// What an agent needs is llms.txt and each page as Markdown. The rest describes services there aren't.
		api: false,
		catalog: false,
		skillMd: false,
		webmcp: false,
	},
	seo: { og: { enabled: false } },
	deployment: { site: "https://www.kurowire.com", base: "/docs" },
});
