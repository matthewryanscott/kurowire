// One grid in every theme: a press on a name shows it in that one.
import { sure } from "../../sure.ts";

export function looks(box: HTMLElement): void {
	const names = [...box.querySelectorAll<HTMLElement>("[data-look]")];
	const pictures = [...box.querySelectorAll<HTMLImageElement>("[data-picture]")];
	/** The one that was asked for last. */
	let at = "";
	const show = async (theme: string) => {
		at = theme;
		for (const button of names) {
			button.setAttribute("aria-pressed", String(button.dataset.look === theme));
		}
		const wanted = sure(pictures.find(({ dataset }) => dataset.picture === theme));
		// One that isn't there yet would leave a hole.
		await wanted.decode().catch(() => undefined);
		if (at !== theme || wanted.classList.contains("on")) {
			return;
		}
		for (const each of pictures) {
			// The one before stays below until the new one covers it.
			each.classList.toggle("was", each.classList.contains("on"));
			each.classList.toggle("on", each === wanted);
		}
	};
	for (const button of names) {
		button.addEventListener("click", () => void show(sure(button.dataset.look)));
	}
}
