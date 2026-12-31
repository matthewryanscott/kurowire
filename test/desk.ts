// The grid's page in a browser, for a test of its own, with the hands to work on it.
import { rm } from "node:fs/promises";
import { BACKGROUND_CONTEXT as context, SIGN_IN_STORAGE } from "@earendil-works/pi-roam/v1";
import { SignIns } from "@earendil-works/pi-roam/v1/server/sign-in";
import { Browser, openPage, owner, person, TEST_MODEL_PROVIDER, targetPath } from "@earendil-works/pi-roam/v1/testing";
import { STAGE } from "./elements.ts";
import { Hands } from "./hands.ts";
import { closePage, modelsNamed, pluginCopy, type World, world } from "./kit.ts";

export interface Desk {
	readonly h: Hands;
	readonly w: World;
	/** The folder of the plugin it runs. */
	readonly plugin: string;
	readonly close: () => Promise<void>;
}

/** Where the page of a world's grid is. */
export const addressOf = ({ pi, home, grid }: World) =>
	targetPath([pi, home], { kind: "thing", workspace: home, thing: grid });

/** Large enough for what a test puts on a grid to be near once all of it is fitted to the window. */
export const WINDOW = { width: 2400, height: 1350 };
/** How large the page is, and whether one works it with fingers. */
function viewOf({ phone, tablet, low }: { readonly phone: boolean; readonly tablet: boolean; readonly low: boolean }) {
	if (phone) {
		return { width: 390, height: 844, phone: true };
	}
	if (tablet) {
		return { width: 1180, height: 820, phone: true };
	}
	return { ...(low ? { width: 1100, height: 620 } : WINDOW), phone: false };
}

/** A page on a grid of its own. */
export async function desk({
	looksOnly = false,
	inProject = false,
	low = false,
	phone = false,
	tablet = false,
	hints = false,
	dark = false,
	models,
	more = [],
	idleMs = 60_000,
}: {
	looksOnly?: boolean;
	/** As somebody who may change the project, and nothing in Global. */
	inProject?: boolean;
	/** In a window no taller than a small laptop's. */
	low?: boolean;
	phone?: boolean;
	/** As wide as a tablet, which has the desktop's form, with fingers. */
	tablet?: boolean;
	/** Whether a phone shows what the fingers can do, the first time. */
	hints?: boolean;
	dark?: boolean;
	/** More models than the scripted one, by id and name. */
	models?: Readonly<Record<string, string>>;
	/** Other plugins to have there, by their folders. */
	more?: readonly string[];
	/** How long an agent's process stays once nobody holds anything of it. */
	idleMs?: number;
} = {}): Promise<Desk> {
	const plugin = await pluginCopy();
	const provider = models === undefined ? undefined : await modelsNamed(models);
	const page = await openPage(
		{
			...(provider === undefined
				? { plugins: [plugin, TEST_MODEL_PROVIDER, ...more] }
				: { plugins: [plugin, ...more], shipped: [provider] }),
			as: looksOnly || inProject ? (server, ctx) => person(server, { name: "Mo" }, ctx) : owner,
			viewport: viewOf({ phone, tablet, low }),
			...(dark ? { colorScheme: "dark" as const } : {}),
			idleMs,
		},
		context,
	);
	const w = await world(page.server);
	if (looksOnly || inProject) {
		await w.share({ kind: "person", person: page.as.person }, looksOnly ? "viewer" : "editor");
	}
	const h = new Hands(page);
	if (!hints) {
		// They move what a test is at.
		await h.js(`localStorage.setItem("pasevin.kurowire.hints", '["move","swipe","hold"]')`);
	}
	await page.open(addressOf(w));
	await h.there(STAGE);
	return {
		h,
		w,
		plugin,
		close: async () => {
			await closePage(page);
			await w.close();
			await rm(plugin, { recursive: true, force: true });
			if (provider !== undefined) {
				await rm(provider, { recursive: true, force: true });
			}
		},
	};
}

/** Another person who may edit the project, on a page of their own beside that of `desk`. */
export async function secondPerson({ h, w }: Pick<Desk, "h" | "w">, name = "Mo") {
	const mo = await person(w.t, { name }, context);
	await w.share({ kind: "person", person: mo.person }, "editor");
	const { token } = await w.asServer(async (ctx) =>
		(await ctx.get(SignIns, {})).issue(
			{ ...mo, provider: "test", subject: mo.person, label: "browser test", kind: "browser" },
			ctx,
		),
	);
	const { origin } = h.page;
	const browser = await Browser.start();
	await browser.size({ ...WINDOW, phone: false });
	await browser.open(`${origin}/_pi-roam/signed-in`);
	await browser.evaluate(`localStorage.setItem(${JSON.stringify(SIGN_IN_STORAGE)}, ${JSON.stringify(token)})`);
	await browser.open(`${origin}${addressOf(w)}`);
	const hands = new Hands({ ...h.page, browser });
	await hands.there(STAGE);
	return { h: hands, close: () => browser.close() };
}
