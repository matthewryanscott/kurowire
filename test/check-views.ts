// Opt in with a local database plugin checkout. The database plugin and Pi must not share a plugin root.
import { execFileSync } from "node:child_process";
import { cpSync, globSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { bench, environment, NODE, PI, version } from "../.agents/skills/verify-kurowire/scripts/bench.ts";

const [, , source] = process.argv;
if (!source) {
	throw new Error("Pass the path to a trusted database plugin checkout with dependencies installed.");
}
const checkout = resolve(source);
const pi = join(checkout, PI);
console.log(`Checking View cards on Pi Roam ${version(pi)}`);
const copy = bench({ pi });
try {
	const plugin = mkdtempSync(join(tmpdir(), "kurowire-databases-"));
	try {
		// Only source files and the runtime dependencies. No development SDK or existing DB files.
		const files = globSync("**/*.{ts,tsx,cts,css}", {
			cwd: checkout,
			exclude: ["node_modules/**", "test/**", "**/*.test.ts", ".git/**"],
		});
		for (const file of [...files, "package.json", "plugin.json", "node_modules/@duckdb", "node_modules/zod"]) {
			cpSync(join(checkout, file), join(plugin, file), { recursive: true });
		}
		execFileSync(process.execPath, [...NODE, "--test", "--test-timeout=60000", "test/paired-views.mjs"], {
			cwd: copy.folder,
			stdio: "inherit",
			env: environment({
				PI_ROAM_BROWSER_TESTS: "1",
				VIEW_PLUGIN: plugin,
				VIEW_CONTRACT: join(checkout, "contract.ts"),
			}),
		});
	} finally {
		rmSync(plugin, { recursive: true, force: true });
	}
} finally {
	copy.close();
}
