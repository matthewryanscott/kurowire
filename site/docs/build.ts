// Builds the documentation into dist/, which the site's Dockerfile copies to /docs. A link that leads nowhere, and anything
// else Blume warns of, fails it.
//
//   cd site/docs && npm ci && npm run build      npm run build -- --preview: with the articles that are drafts
//   npm run dev                                  while writing, at the address it says
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { globSync, readFileSync, writeFileSync } from "node:fs";

const [first, ...rest] = process.argv.slice(2);
const isDev = first === "dev";
const flags = isDev ? rest : process.argv.slice(2);

const blume = (...args: readonly string[]) =>
	execFileSync(process.execPath, ["node_modules/blume/bin/blume.mjs", ...args], {
		cwd: import.meta.dirname,
		// Astro, which Blume builds with, would report each build to its makers.
		env: { ...process.env, ASTRO_TELEMETRY_DISABLED: "1" },
		stdio: "inherit",
	});

if (isDev) {
	blume("dev", ...flags);
} else {
	blume("validate", "--strict");
	blume("build", "--strict", ...flags);
	// The site lets no script run that isn't a file of its own. Blume has a few small ones in its pages: each is allowed by
	// what is in it, so nothing else gets in. The Caddyfile reads the list.
	const inline = /<script(?![^>]*\bsrc=)(?![^>]*application\/(?:ld\+)?json)[^>]*>(?<code>[\s\S]*?)<\/script>/gu;
	const hashes = new Set<string>();
	for (const page of globSync(`${import.meta.dirname}/dist/**/*.html`)) {
		for (const { groups } of readFileSync(page, "utf8").matchAll(inline)) {
			hashes.add(
				`'sha256-${createHash("sha256")
					.update(groups?.code ?? "")
					.digest("base64")}'`,
			);
		}
	}
	writeFileSync(`${import.meta.dirname}/dist/scripts.txt`, [...hashes].join(" "));
	console.log(`${hashes.size} scripts in the pages, each allowed by its content`);
}
