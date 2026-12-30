// Pictures of the page as it stands, and all of a theme's on one sheet, side by side: what isn't right stands out among them.

import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { setTimeout as nap } from "node:timers/promises";
import type { Hands } from "../../../../test/hands.ts";
import { wears } from "../../../../test/wearing.ts";
import type { Look } from "./asked.ts";
import { loud, louder } from "./loud.ts";
import { keeps } from "./unchanged.ts";

/** Until what changes its colour softly has done so. */
const SOFTLY = 350;
const GAP = 24;

/** Takes pictures of `h`'s page into the folder `proof`. */
export class Camera {
	readonly #h: Hands;
	readonly #proof: string;
	/** Each theme's, in the order they were taken. */
	readonly #taken = new Map<string, string[]>();
	/** What kept its own look in the loud theme, and where. */
	readonly #kept = new Map<string, string>();

	constructor(h: Hands, proof: string) {
		this.#h = h;
		this.#proof = proof;
	}

	/** Puts `look` on, in all of Pi, takes picture `name` and says where it is. */
	async take(look: Look, name: string): Promise<void> {
		await this.#h.js(wears(look.theme, look.theme !== undefined, look.scheme));
		await nap(SOFTLY);
		const path = join(this.#proof, `${look.id}-${name}.png`);
		await this.#h.page.browser.screenshot(path);
		this.#taken.set(look.id, [...(this.#taken.get(look.id) ?? []), path]);
		console.log(path);
		if (look.theme === loud) {
			for (const each of await keeps(this.#h, loud, louder)) {
				this.#kept.set(each, this.#kept.get(each) ?? name);
			}
		}
	}
	/** What the page shows where one should have come to `name`, and didn't. */
	lost(name: string): Promise<void> {
		return this.#h.page.browser.screenshot(join(this.#proof, `lost-${name}.png`));
	}

	/** Says what has a value of its own, and lays each theme's pictures side by side, `wide` pixels each, so many `across`. */
	async sheets(what: string, { wide, across }: { readonly wide: number; readonly across: number }): Promise<void> {
		for (const [each, where] of this.#kept) {
			console.log(`keeps its own look: ${each} (${where})`);
		}
		const { browser } = this.#h.page;
		await browser.call("Page.navigate", { url: "about:blank" });
		await browser.wait("location.href === 'about:blank'");
		for (const [id, paths] of this.#taken) {
			const shots = await Promise.all(
				paths.map(async (each) => [basename(each, ".png"), (await readFile(each)).toString("base64")] as const),
			);
			const all = shots.map(
				([name, data]) =>
					`<figure><img src="data:image/png;base64,${data}"><figcaption>${name}</figcaption></figure>`,
			);
			await this.#h.js(`(() => {
				document.body.style.cssText = "display: grid; grid-template-columns: repeat(${across}, ${wide}px); gap: ${GAP}px; margin: 0; padding: ${GAP}px; background: #777; color: #fff; font: 15px system-ui; width: max-content;";
				document.body.innerHTML = ${JSON.stringify(all.join(""))};
				for (const each of document.querySelectorAll("figure")) each.style.margin = 0;
				for (const each of document.querySelectorAll("img")) each.style.cssText = "display: block; width: ${wide}px;";
			})()`);
			await browser.wait("[...document.images].every((each) => each.complete && each.naturalWidth > 0)");
			const [width, height] = await this.#h.js<[number, number]>(
				"[Math.ceil(document.body.scrollWidth), Math.ceil(document.body.scrollHeight)]",
			);
			await browser.size({ width, height, phone: false });
			const path = join(this.#proof, `${id}-${what}.png`);
			await browser.screenshot(path);
			console.log(`All of ${id}: ${path}`);
		}
	}
}
