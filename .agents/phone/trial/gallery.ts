// The page one starts from: three ways to try it, then the pictures, today's beside the trial's, each with a sentence.
// `node .agents/phone/trial/gallery.ts <pictures> <site>`
//
// First comes the trial inside Radius's page, for that is how Pi is opened on a phone. Two more sets of pictures lie behind it:
// a page of its own, and a smaller phone.

import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [pictures = "", site = ""] = process.argv.slice(2);
const out = join(site, "look");
mkdirSync(out, { recursive: true });

interface Set_ {
	readonly name: string;
	/** Its page, and where its pictures lie. */
	readonly page: string;
	readonly now: string;
	readonly today: string;
	readonly wide: number;
}
const SETS: readonly [Set_, ...Set_[]] = [
	{ name: "inside Radius's page, 390 × 662", page: "../index.html", now: "radius", today: "radius-today", wide: 390 },
	{ name: "a page of its own, 390 × 844", page: "alone.html", now: "new", today: "today", wide: 390 },
	{ name: "a page of its own, 360 × 740", page: "360.html", now: "new-360", today: "today-360", wide: 360 },
];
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
		"The first time",
		[
			{
				name: "On the map",
				says: "A finger of light moves it, two zoom it, and the map goes along. Once, and any touch ends it.",
				now: ["hint-move", "hint-zoom"],
			},
			{
				name: "Inside, and back again",
				says: "The page shows who is next. Later a card is held, and comes off the ground.",
				now: ["hint-swipe", "hint-hold"],
			},
		],
	],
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
				name: "Laid on another",
				says: "Let go on another note, the two become one card. The words stand above, where no finger is. Undo takes it back.",
				now: ["map-joins", "map-grouped"],
			},
			{
				name: "All of it",
				says: "Two fingers, or the ⋯. There is the map, and everything one needs less often.",
				today: "15-more",
				now: ["more"],
			},
			{ name: "Three hundred", says: "240 agents and 60 notes. From afar all of them, and who needs you is filled.", now: ["fleet", "fleet-all"] },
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
				says: "The whole screen for one conversation. Its name stands in the bar that is there anyway, so there is no second one.",
				today: "07-large",
				now: ["inside"],
			},
			{
				name: "Writing",
				says: "The conversation and the box, right on the keyboard.",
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
];

/** One page of pictures. */
function page(set: Set_): string {
	const isFirst = set === SETS[0];
	/** From where the page lies to its pictures. */
	const to = isFirst ? "look/" : "";
	const made = new Map<string, readonly [number, number]>();
	/** The picture `file` as the page shows it: smaller, and named after what it is. */
	const picture = (from: "today" | "now", file: string): string | undefined => {
		const source = join(pictures, set[from], `${from === "today" ? `${set.wide}-` : ""}${file}.png`);
		if (!existsSync(source)) {
			return undefined;
		}
		const name = `${set[from]}-${file}.webp`;
		const target = join(out, name);
		if (!existsSync(target) || statSync(target).mtimeMs < statSync(source).mtimeMs) {
			execFileSync("magick", [source, "-resize", `${set.wide * 2}x${set.wide * 5}>`, "-quality", "82", target]);
		}
		const [w = 780, h = 1688] = execFileSync("magick", ["identify", "-format", "%w %h", target])
			.toString()
			.split(" ")
			.map(Number);
		made.set(name, [w, h]);
		return name;
	};
	const figure = (name: string | undefined, says: string, words: string): string => {
		const [w, h] = made.get(name ?? "") ?? [780, 1688];
		return name === undefined
			? ""
			: `<figure><a href="${to}${name}"><img src="${to}${name}" width="${w}" height="${h}" loading="lazy" alt="${says}"></a><figcaption>${words}</figcaption></figure>`;
	};
	const show = ({ name, says, today, now, isTurned }: Shown): string => {
		const before = today === undefined ? "" : figure(picture("today", today), `${name}, today`, "Today");
		const after = now
			.map((each) => figure(picture("now", each), `${name}, in the trial`, before === "" ? "" : "New"))
			.join("");
		return after === ""
			? ""
			: `<section class="pair${isTurned ? " turned" : ""}"><h3>${name}</h3><p>${says}</p><div>${before}${after}</div></section>`;
	};
	const small = (file: string, words: string) => {
		const name = picture("now", file);
		return name === undefined
			? ""
			: `<a href="${to}${name}"><img src="${to}${name}" loading="lazy" alt="${words}"><span>${words}</span></a>`;
	};
	const flow = PLACES.map(
		({ place, name, from }) =>
			`<div><a href="${to}${picture("now", place)}"><img src="${to}${picture("now", place)}" alt="${name}"></a><b>${name}</b><div class="opens">${from.map(([file, words]) => small(file, words)).join("")}</div></div>`,
	).join("<i>tap&nbsp;→<br>←&nbsp;back</i>");
	const others = SETS.filter((each) => each !== set).map(
		(each) => `<a href="${isFirst ? `look/${each.page}` : each.page}">${each.name}</a>`,
	);
	const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="theme-color" content="#0e141d"><meta name="robots" content="noindex"><title>Kurowire on the phone</title><style>${STYLE.replace("FONT", `${isFirst ? "" : "../"}fonts/NiphraSans-latin.woff2`)}</style></head><body>
<h1>Kurowire on the phone</h1>
<p class="lead">The grid is a map, and a card is a place one steps into.</p>
${isFirst ? TRY : ""}
<ol>${PRINCIPLES.map(([name, line]) => `<li><b>${name}</b><p>${line}</p></li>`).join("")}</ol>
<h2>The map of screens</h2>
<p>Two places. Everything else is a sheet over one of them.</p>
<div class="flow">${flow}</div>
${PARTS.map(([name, all]) => [name, all.map(show).join("")] as const)
	.filter(([, all]) => all !== "")
	.map(([name, all]) => `<h2>${name}</h2><div class="pairs">${all}</div>`)
	.join("")}
<h2>More pictures</h2>
<p class="other">These are ${set.name}. The same as ${others.join(", or as ")}.</p>
</body></html>`;
	writeFileSync(join(out, set.page), html);
	return `${set.name}: ${made.size} pictures`;
}
const PRINCIPLES = [
	["One bar, never two", "A bar is there anyway, so the names stand in it."],
	["The thumb's line", "What one presses stands at the foot, in one line."],
	["In, next door, out", "A tap, a swipe, back. No fourth thing to learn."],
	["Who writes has the screen", "The conversation and the box, nothing else."],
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
/** The ways in. First what is asked now: a minute for the keyboard; then the trial as one sees it on the first day. */
const TRY = `<a class="try" href="radius.html?check">One minute: is the box free now?</a>
<p>The keyboard comes up, and you say yes or not yet. Brave had laid a thin line over the box.</p>
<ul>
<li><a href="radius.html?first">Try it, as on the first day</a><p>With three hints that come once. Inside Radius's page, as you open Pi.</p></li>
<li><a href="trial.html">As a page of its own</a><p>From the home screen, or in a tab without Radius around it.</p></li>
</ul>
<p>Everything in it is invented. Your Mac writes down what your phone does, sizes and times, and nothing you type.</p>`;
const STYLE = `
@font-face{font-family:"Niphra Sans";src:url(FONT) format("woff2");font-weight:200 800}
*{box-sizing:border-box}
html{background:#0e141d;color:#dcecf7;font:16px/1.5 "Niphra Sans","Helvetica Neue",sans-serif;-webkit-text-size-adjust:100%}
body{max-width:1180px;margin:0 auto;padding:calc(24px + env(safe-area-inset-top)) 16px calc(60px + env(safe-area-inset-bottom))}
h1{margin:0 0 6px;font-size:28px;line-height:1.2;font-weight:600}
h2{margin:52px 0 4px;color:#35dcff;font-size:22px;font-weight:600}
h3{margin:0;font-size:18px;font-weight:600}
p{margin:0;color:#90a5ba}
.lead{max-width:56ch;font-size:18px;color:#b7c9d9}
.try{display:flex;align-items:center;justify-content:center;min-height:56px;max-width:460px;margin:20px 0 8px;border-radius:3px;background:#35dcff;color:#031218;font-weight:600;font-size:18px;text-decoration:none}
ul{max-width:460px;margin:22px 0 20px;padding:0;border-top:1px solid #28384c;list-style:none}
ul li{position:relative;padding:12px 28px 12px 0;border-bottom:1px solid #28384c}
ul a{color:#dcecf7;font-weight:600;text-decoration:none}
ul a::after{position:absolute;inset:0;content:""}
ul li::after{position:absolute;top:50%;right:6px;width:8px;height:8px;border:solid #90a5ba;border-width:1.5px 1.5px 0 0;content:"";transform:translateY(-50%) rotate(45deg)}
ul p{font-size:15px}
ol{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:14px 28px;margin:36px 0 0;padding:0;list-style:none}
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
.other a{color:#35dcff}
.opens{display:grid;grid-template-columns:1fr 1fr;gap:10px}
.opens a{color:#90a5ba;font-size:13px;text-decoration:none}
.opens span{display:block;padding-top:3px}`;

for (const set of SETS) {
	console.log(page(set));
}
writeFileSync(join(out, "index.html"), '<!doctype html><meta http-equiv="refresh" content="0; url=../">');
