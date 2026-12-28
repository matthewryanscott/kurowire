// One grid in every theme. It goes from one to the next while it is seen, until somebody picks one: that stays.
import { sure } from "../../sure.ts";
import { inView } from "./inview.ts";

/** How long each is looked at, in milliseconds. */
const LASTS = 3600;

export function looks(box: HTMLElement, still: boolean): void {
	const all = (what: string) => [...box.querySelectorAll<HTMLElement>(`[data-${what}]`)];
	const [names, times, words, pictures] = [
		all("look"),
		all("time"),
		all("about"),
		all("picture") as HTMLImageElement[],
	];
	/** The picture that is on, and the ones to go through. */
	let at = "pi";
	const order = pictures.map(({ dataset }) => sure(dataset.picture));
	let isPicked = still;
	let next: ReturnType<typeof setTimeout> | undefined;

	/** Which theme a picture is of: Deep Field has two. */
	const themeOf = (picture: string) =>
		times.some(({ dataset }) => dataset.time === picture) ? "deep-field" : picture;
	const show = async (picture: string) => {
		at = picture;
		const theme = themeOf(picture);
		for (const button of names) {
			button.setAttribute("aria-pressed", String(button.dataset.look === theme));
		}
		for (const button of times) {
			button.setAttribute("aria-pressed", String(button.dataset.time === picture));
		}
		for (const each of words) {
			each.classList.toggle("on", each.dataset.about === theme);
		}
		box.toggleAttribute("data-has-times", theme === "deep-field");
		const wanted = sure(pictures.find(({ dataset }) => dataset.picture === picture));
		// One that isn't there yet would leave a hole.
		await wanted.decode().catch(() => undefined);
		if (at !== picture || wanted.classList.contains("on")) {
			return;
		}
		for (const each of pictures) {
			// The one before stays below until the new one covers it.
			each.classList.toggle("was", each.classList.contains("on"));
			each.classList.toggle("on", each === wanted);
		}
	};
	const goOn = () => {
		next = setTimeout(async () => {
			await show(sure(order[(order.indexOf(at) + 1) % order.length]));
			if (!isPicked) {
				goOn();
			}
		}, LASTS);
	};
	const pick = (picture: string | undefined) => {
		isPicked = true;
		clearTimeout(next);
		void show(sure(picture));
	};
	for (const button of names) {
		button.addEventListener("click", () => pick(button.dataset.look));
	}
	for (const button of times) {
		button.addEventListener("click", () => pick(button.dataset.time));
	}
	inView(
		sure(box.querySelector("figure")),
		(seen) => {
			clearTimeout(next);
			if (seen && !isPicked) {
				goOn();
			}
		},
		0.35,
	);
}
