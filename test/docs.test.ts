// The documentation says what there is. A release runs this, so none is made without its pages.
import assert from "node:assert/strict";
import { it } from "node:test";
import { undocumented } from "../.agents/skills/verify-kurowire/scripts/docs.ts";
import "./proof.ts";

it("every command, tool, setting and theme is on its page of the documentation, and nothing that isn't there", () => {
	assert.deepEqual(undocumented(), []);
});
