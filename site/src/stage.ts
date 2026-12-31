// Films to choose from: one is there, and it plays once when somebody presses its name or swipes to it, then stands at its end.
// Nothing here turns by itself. Only the first plays by itself, once, as soon as the page rests with it in sight: so one sees
// that these are films.
import { sure } from "../../sure.ts";
import { inView } from "./inview.ts";

/** How long the page has to rest before the first one plays, and for how long nothing has moved when a swipe is over. */
const [RESTED, SWIPED] = [500, 140];
/** How long a pointer has to stay on one: on its way across, it chooses none. */
const MEANT = 160;

interface One {
	readonly one: HTMLElement;
	readonly name: HTMLButtonElement;
	readonly video: HTMLVideoElement;
}
type Timer = ReturnType<typeof setTimeout> | undefined;

/** `still`: for whoever asked for less motion a press on a name only shows it, and Play plays it. */
export function stage(box: HTMLElement, still: boolean): void {
	const all = [...box.children].map((child): One => {
		const one = child as HTMLElement;
		const video = sure(one.querySelector("video"));
		plays(video);
		return { one, name: pressable(one), video };
	});
	let [at, seen, isBegun] = [0, false, still];
	const choose = (to: number, isPlayed: boolean) => {
		if (to !== at) {
			sure(all[at]).video.pause();
		}
		at = to;
		for (const [n, { one, name }] of all.entries()) {
			one.classList.toggle("on", n === at);
			name.setAttribute("aria-pressed", String(n === at));
		}
		if (isPlayed) {
			isBegun = true;
			const { video } = sure(all[at]);
			video.currentTime = 0;
			void video.play().catch(() => undefined);
		}
	};

	let meant: Timer;
	const listen = ({ one, name, video }: One, n: number) => {
		name.addEventListener("click", () => choose(n, !still));
		// A press on the picture is one on Play, or on Pause.
		video.addEventListener("click", () => {
			if (video.paused) {
				choose(n, true);
			} else {
				video.pause();
			}
		});
		if (box.dataset.stage !== "hover") {
			return;
		}
		one.addEventListener("pointerenter", ({ pointerType }) => {
			clearTimeout(meant);
			if (pointerType === "mouse" && n !== at) {
				meant = setTimeout(() => choose(n, !still), MEANT);
			}
		});
		one.addEventListener("pointerleave", () => clearTimeout(meant));
	};
	for (const [n, each] of all.entries()) {
		listen(each, n);
	}

	let moved: Timer;
	box.addEventListener(
		"scroll",
		() => {
			clearTimeout(moved);
			moved = setTimeout(() => {
				const front = inFront(box, all);
				if (box.scrollWidth > box.clientWidth + 1 && front !== at) {
					choose(front, !still);
				}
			}, SWIPED);
		},
		{ passive: true },
	);

	let rested: Timer;
	const begins = () => {
		clearTimeout(rested);
		if (seen && !isBegun) {
			rested = setTimeout(() => !isBegun && seen && choose(at, true), RESTED);
		}
	};
	addEventListener("scroll", begins, { passive: true });
	inView(
		box,
		(isSeen) => {
			seen = isSeen;
			if (!seen) {
				sure(all[at]).video.pause();
			}
			begins();
		},
		0.6,
	);
	choose(0, false);
}

/** Its button: Play, Pause while it does, Play again once it is through. */
function plays(video: HTMLVideoElement): void {
	const button = document.createElement("button");
	button.type = "button";
	const show = () => {
		const rests = video.ended ? "Play again" : "Play";
		button.textContent = video.paused ? rests : "Pause";
		video.toggleAttribute("data-plays", !video.paused);
	};
	for (const what of ["play", "pause", "ended"]) {
		video.addEventListener(what, show);
	}
	// Until it has a picture of its own, its still stays.
	video.addEventListener("timeupdate", () => video.toggleAttribute("data-seen", true), { once: true });
	button.addEventListener("click", () => {
		if (video.paused) {
			void video.play();
		} else {
			video.pause();
		}
	});
	video.after(button);
	show();
}

/** Its name becomes a button, by which it is chosen. */
function pressable(one: HTMLElement): HTMLButtonElement {
	const name = sure(one.querySelector("h3"));
	const button = document.createElement("button");
	button.type = "button";
	button.append(...name.childNodes);
	name.append(button);
	return button;
}

/** The one nearest to the start of the row. */
function inFront(box: HTMLElement, all: readonly One[]): number {
	const from = box.getBoundingClientRect().left;
	const away = all.map(({ one }) => Math.abs(one.getBoundingClientRect().left - from));
	return away.indexOf(Math.min(...away));
}
