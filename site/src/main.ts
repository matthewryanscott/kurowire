// The site's few moving parts. By itself only the film at the top plays, while it is seen; all else moves as somebody scrolls or
// presses: the wire, the chat that comes apart, the films to choose from, the themes, the promo, and the addresses to copy. And
// what is counted of it. Both pages have this one script: each has some of the parts.
import { sure } from "../../sure.ts";
import { cinema, film } from "./films.ts";
import { insights } from "./insights.ts";
import { install } from "./install.ts";
import { kuro } from "./kuro.ts";
import { looks } from "./looks.ts";
import { stage } from "./stage.ts";
import { untie } from "./untie.ts";
import { wire } from "./wire.ts";

/** Where parts of the first page are that it had before. */
const MOVED: Readonly<Record<string, string>> = {
	"#concepts": "/concepts",
	"#ideas": "/concepts#ideas",
	"#pi-roam": "#start",
};
const moved = MOVED[location.hash];
if (moved !== undefined && document.querySelector(location.hash) === null) {
	location.replace(moved);
}

/** Whoever asks for less motion gets what is there at the end of it. */
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

/** What a picture is clipped to counts as out of sight, and it would load only as it moves in: these do once one is near. */
function arrives(box: Element): void {
	const near = new IntersectionObserver(
		(entries) => {
			if (entries.at(-1)?.isIntersecting === true) {
				near.disconnect();
				for (const picture of box.querySelectorAll("img")) {
					picture.loading = "eager";
				}
			}
		},
		{ rootMargin: "1200px" },
	);
	near.observe(box);
}

for (const box of document.querySelectorAll<HTMLElement>("[data-film]")) {
	film(box, still);
}
for (const box of document.querySelectorAll<HTMLElement>("[data-stage]")) {
	stage(box, still);
}
for (const box of document.querySelectorAll<HTMLElement>("[data-looks]")) {
	looks(box);
}
const turn = document.querySelector(".turn");
if (turn !== null && !still) {
	arrives(turn);
}
wire(still);
untie(still);

const kuros = [...document.querySelectorAll<SVGSVGElement>("[data-kuro]")].map((svg) => ({ svg, ...kuro(svg, still) }));
// The address of the plugin is taken along: whoever stands beside it is glad.
const count = insights();
install((which, address) => {
	count(`install-${which}`);
	const block = sure(address.closest(".block"));
	for (const { svg, glad } of kuros) {
		if (block.contains(svg)) {
			glad();
		}
	}
});
cinema();
