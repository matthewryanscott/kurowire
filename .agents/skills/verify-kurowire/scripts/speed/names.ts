// Read by Node before a run that says where time goes: Pi builds its page with every name as it is written then, so that
// what the browser counts can be told by who did it. It changes what is built in that run, and no file.
import { registerHooks } from "node:module";

const BUILDS = [/chord\/dist\/node\/surfaces\/bundle\.js$/u, /chord\/dist\/node\/plugins\/build\.js$/u];
const SHORT = "minify: true,";

registerHooks({
	load(url, context, next) {
		const loaded = next(url, context);
		const { source } = loaded;
		if (source === undefined || source === null || !BUILDS.some((file) => file.test(url))) {
			return loaded;
		}
		const text = typeof source === "string" ? source : Buffer.from(source as Uint8Array).toString();
		if (!text.includes(SHORT)) {
			throw new Error(`${url} builds in another way now`);
		}
		return { ...loaded, source: text.replace(SHORT, "minify: false,") };
	},
});
