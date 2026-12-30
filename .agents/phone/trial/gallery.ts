// The page with the pictures: today's beside the trial's, each with a sentence. It is given out beside the trial, under /look/.
// `node .agents/phone/trial/gallery.ts <folder with today and new> <site>`

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [pictures = "", site = "", wide = "390"] = process.argv.slice(2);
/** The usual size is the first page; another one stands beside it. */
const isFirst = wide === "390";
const out = join(site, "look");
mkdirSync(out, { recursive: true });

interface Shown {
	readonly name: string;
	readonly says: string;
	readonly today?: string;
	readonly now: readonly string[];
	/** Taken with the phone turned: one below the other. */
	readonly isTurned?: true;
}
const PARTS: readonly (readonly [string, readonly Shown[]])[] = [
	[
		"The map",
		[
			{
				name: "One comes in",
				says: "Three cards beside each other, and one line for the thumb.",
				today: "02-grid",
				now: ["map"],
			},
			{
				name: "From near",
				says: "A card fills the width, and the conversation can be read without going in.",
				today: "05-tomas-near",
				now: ["map-near"],
			},
			{
				name: "Held",
				says: "Hold a card and it comes along. Let go where it was, and it says what one can do with it.",
				now: ["map-held", "map-menu"],
			},
			{
				name: "All of it",
				says: "For the whole sector, two fingers. Or the ⋯, which has the map, too.",
				today: "15-more",
				now: ["more"],
			},
			{ name: "Three hundred", says: "The same with 240 agents and 60 notes.", now: ["fleet", "fleet-all"] },
			{
				name: "Several at once",
				says: "The thumb's line says how many, and what can be done with them.",
				now: ["map-pick", "map-all"],
			},
		],
	],
	[
		"Inside a card",
		[
			{
				name: "One tap",
				says: "The whole screen for one conversation. Its name stands in Pi's bar, so there is no second one.",
				today: "07-large",
				now: ["inside"],
			},
			{
				name: "Writing",
				says: "A name, the conversation, the box. The box rises with the keyboard.",
				today: "07c-large-keys",
				now: ["inside-keys"],
			},
			{
				name: "A long answer",
				says: "The box grows to five lines, and one can still read back.",
				now: ["inside-long", "inside-reads"],
			},
			{
				name: "The next one",
				says: "A swipe goes next door, and the names go along with the finger.",
				now: ["swipe", "inside-operator"],
			},
			{
				name: "Who is here",
				says: "A tap on the name, for those who don't want to swipe through two hundred.",
				today: "06-find",
				now: ["list"],
			},
		],
	],
	[
		"What an agent asks",
		[
			{
				name: "A question",
				says: "Answers as wide as the screen. The way to send them stands where the box was.",
				today: "16b-question-large",
				now: ["question"],
			},
			{
				name: "And the next one",
				says: "Sent, and whoever else needs you is one tap away.",
				now: ["question-own", "question-sent"],
			},
		],
	],
	[
		"Everything else comes from below",
		[
			{
				name: "A new agent",
				says: "A role, what it should start on, and one button under the thumb.",
				today: "08-agent-dialog",
				now: ["new-agent"],
			},
			{
				name: "Its field, with the keyboard",
				says: "What one writes stays in sight, and so does the button.",
				today: "08c-agent-dialog-keys",
				now: ["new-agent-keys"],
			},
			{
				name: "Settings",
				says: "Each row over the whole width, and nothing runs off the side.",
				today: "09-settings",
				now: ["settings-grid"],
			},
			{
				name: "Roles",
				says: "One list, and one thing at a time.",
				today: "11-settings-roles",
				now: ["settings-roles"],
			},
			{
				name: "Look",
				says: "Themes and letters, tried at once.",
				today: "10-settings-look",
				now: ["settings-look"],
			},
			{
				name: "Sectors",
				says: "What goes on in each, and Merge where there is something to.",
				today: "14-sectors",
				now: ["sectors"],
			},
			{ name: "Merge", says: "What comes of it, then one button.", now: ["merge", "running"] },
			{
				name: "A plan, a file",
				says: "One tap from the conversation, as wide as the screen.",
				now: ["plan", "file"],
			},
		],
	],
	[
		"Notes, cells, groups",
		[
			{
				name: "A note",
				says: "The page is the note. Its boxes can be ticked while reading.",
				today: "17-note-large",
				now: ["note"],
			},
			{
				name: "Written in",
				says: "The text has the screen, and four signs lie over the keyboard.",
				today: "17c-note-edit-keys",
				now: ["note-writes"],
			},
			{ name: "Many in one", says: "A cell and a group are pages, too.", now: ["cell", "group"] },
			{
				name: "Nobody here yet",
				says: "One question, and the box where it always is.",
				today: "18-empty",
				now: ["empty"],
			},
		],
	],
	[
		"The same in every coat",
		[
			{ name: "By day", says: "Pi's own look, light, for the sun.", now: ["light-map", "light-inside"] },
			{ name: "Other themes", says: "Deep Field and Flight Plan.", now: ["deep-map", "plan-inside"] },
			{ name: "Large letters", says: "At 135 and at 200 percent.", now: ["letters-map", "letters-double"] },
			{
				name: "Turned",
				says: "Pi's sidebar stands beside it then. The form stays, and while one writes the name gives its line away.",
				now: ["side-map", "side-inside", "side-keys"],
				isTurned: true,
			},
		],
	],
	[
		"Inside Radius's page",
		[
			{
				name: "Its bar, and ours below",
				says: "There the top is Radius's own, with no room for a name. So a name gets a line, and the sector's lies on the map.",
				now: ["shared-map", "shared-inside"],
			},
			{
				name: "Writing there",
				says: "The phone doesn't tell a page in a frame of its keyboard. The box rises by what it was last time.",
				now: ["shared-keys"],
			},
		],
	],
];

const made = new Map<string, readonly [number, number]>();
/** The picture `file` as the page shows it: smaller, and named after what it is. */
function picture(from: "today" | "new", file: string): string | undefined {
	const source = join(
		pictures,
		isFirst ? from : `${from}-${wide}`,
		`${from === "today" ? `${wide}-` : ""}${file}.png`,
	);
	if (!existsSync(source)) {
		console.log(`not there: ${source}`);
		return undefined;
	}
	const name = `${isFirst ? "" : `${wide}-`}${from}-${file}.webp`;
	const target = join(out, name);
	if (!existsSync(target) || statSync(target).mtimeMs < statSync(source).mtimeMs) {
		execFileSync("magick", [source, "-resize", `${Number(wide) * 2}x${Number(wide) * 5}>`, "-quality", "82", target]);
	}
	const [w = 780, h = 1688] = execFileSync("magick", ["identify", "-format", "%w %h", target])
		.toString()
		.split(" ")
		.map(Number);
	made.set(name, [w, h]);
	return name;
}
const figure = (name: string | undefined, says: string, words: string): string => {
	const [w, h] = made.get(name ?? "") ?? [780, 1688];
	return name === undefined
		? ""
		: `<figure><a href="${name}"><img src="${name}" width="${w}" height="${h}" loading="lazy" alt="${says}"></a><figcaption>${words}</figcaption></figure>`;
};
const show = ({ name, says, today, now, isTurned }: Shown): string => {
	const before = today === undefined ? "" : figure(picture("today", today), `${name}, today`, "Today");
	const after = now
		.map((each) => figure(picture("new", each), `${name}, in the trial`, before === "" ? "" : "New"))
		.join("");
	return `<section class="pair${isTurned ? " turned" : ""}"><h3>${name}</h3><p>${says}</p><div>${before}${after}</div></section>`;
};
const PRINCIPLES = [
	["One bar, never two", "Pi's bar is there anyway, so the names stand in it."],
	["The thumb's line", "What one presses stands at the foot, in one line."],
	["In, next door, out", "A tap, a swipe, back. No fourth thing to learn."],
	["Who writes has the screen", "A name, the conversation, the box."],
	["One foot", "The box, or the button that answers. Never both."],
	["As wide as the phone", "All the rest comes up from below. No card in a card."],
	["The phone moves it", "Nothing is drawn anew while a finger is on the glass."],
	["Readable in the sun", "Letters keep their size however far out one is."],
];
/** The two places, and what opens from each. */
const PLACES = [
	{
		place: "map",
		name: "The map",
		from: [
			["sectors", "its name"],
			["new-agent", "+"],
			["more", "⋯"],
			["map-menu", "hold a card"],
		],
	},
	{
		place: "inside",
		name: "Inside a card",
		from: [
			["list", "its name"],
			["plan", "the plan"],
			["card-menu", "⋮"],
			["swipe", "a swipe"],
		],
	},
] as const;
const small = (file: string, words: string) => {
	const name = picture("new", file);
	return name === undefined
		? ""
		: `<a href="${name}"><img src="${name}" loading="lazy" alt="${words}"><span>${words}</span></a>`;
};
const flow = PLACES.map(
	({ place, name, from }) =>
		`<div><a href="${picture("new", place)}"><img src="${picture("new", place)}" alt="${name}"></a><b>${name}</b><div class="opens">${from.map(([file, words]) => small(file, words)).join("")}</div></div>`,
).join("<i>tap&nbsp;→<br>←&nbsp;back</i>");

writeFileSync(
	join(out, isFirst ? "index.html" : `${wide}.html`),
	`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#0e141d"><meta name="robots" content="noindex"><title>Kurowire on the phone: pictures</title><style>
@font-face{font-family:"Niphra Sans";src:url(../fonts/NiphraSans-latin.woff2) format("woff2");font-weight:200 800}
*{box-sizing:border-box}
html{background:#0e141d;color:#dcecf7;font:16px/1.5 "Niphra Sans","Helvetica Neue",sans-serif;-webkit-text-size-adjust:100%}
body{max-width:1180px;margin:0 auto;padding:calc(24px + env(safe-area-inset-top)) 16px calc(60px + env(safe-area-inset-bottom))}
h1{margin:0 0 6px;font-size:28px;line-height:1.2;font-weight:600}
h2{margin:52px 0 4px;color:#35dcff;font-size:22px;font-weight:600}
h3{margin:0;font-size:18px;font-weight:600}
p{margin:0;color:#90a5ba}
.lead{max-width:56ch;font-size:18px;color:#b7c9d9}
.try{display:flex;align-items:center;justify-content:center;min-height:52px;max-width:420px;margin:20px 0 8px;border-radius:3px;background:#35dcff;color:#031218;font-weight:600;font-size:18px;text-decoration:none}
ol{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px 28px;margin:28px 0 0;padding:0;list-style:none}
ol b{display:block}
.pairs{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,500px),1fr));gap:40px 32px;margin-top:18px}
.pair>div{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:12px}
.turned>div{grid-template-columns:1fr}
figure{margin:0}
img{display:block;width:100%;height:auto;border:1px solid #28384c;border-radius:10px;background:#141c28}
figcaption{padding-top:6px;color:#90a5ba;font-size:14px;text-align:center}
figcaption:empty{display:none}
.flow{display:grid;grid-template-columns:1fr auto 1fr;gap:8px;max-width:760px;margin-top:16px}
.flow>div{text-align:center}
.flow b{display:block;margin:8px 0 10px}
.flow i{padding-top:34vw;color:#35dcff;font-style:normal;font-size:13px;line-height:1.6;white-space:nowrap}
@media(min-width:760px){.flow i{padding-top:260px}}
.other{margin-top:10px}
.other a{color:#35dcff}
.opens{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.opens a{color:#90a5ba;font-size:13px;text-decoration:none}
.opens span{display:block;padding-top:3px}
</style></head><body>
<h1>Kurowire on the phone</h1>
<p class="lead">The grid is a map, and a card is a place one steps into.</p>
<a class="try" href="../">Try it</a>
<p>Best on the phone itself. Everything in it is invented, and nothing you write goes anywhere.</p>
<p class="other"><a href="../framed.html">The same as it is inside Radius's page</a></p>
<p class="other">${isFirst ? 'These are at 390 × 844. <a href="360.html">The same at 360 × 740</a>' : 'These are at 360 × 740. <a href="./">The same at 390 × 844</a>'}</p>
<ol>${PRINCIPLES.map(([name, line]) => `<li><b>${name}</b><p>${line}</p></li>`).join("")}</ol>
<h2>The map of screens</h2>
<p>Two places. Everything else is a sheet over one of them.</p>
<div class="flow">${flow}</div>
${PARTS.map(([name, all]) => `<h2>${name}</h2><div class="pairs">${all.map(show).join("")}</div>`).join("")}
</body></html>`,
);
console.log(`${made.size} pictures`);
