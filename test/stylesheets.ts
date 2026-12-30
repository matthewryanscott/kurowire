// The plugin's stylesheets, as they are written.
import { glob, readFile } from "node:fs/promises";

/** Each by its file. */
export const stylesheets = async (): Promise<readonly (readonly [string, string])[]> => {
	const files: string[] = [];
	for await (const file of glob("**/*.css", { exclude: (name) => name === "node_modules" || name === "site" })) {
		files.push(file);
	}
	return Promise.all(files.map(async (file) => [file, await readFile(file, "utf8")] as const));
};
