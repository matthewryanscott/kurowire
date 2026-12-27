// What an operator does with roles, if its person asks: sees which there are, saves one, deletes one.

import { arr, bool, described, obj, opt, str } from "@earendil-works/pi-roam/v1";
import type { HarnessTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { OwnPlace } from "../roles/kept.ts";
import { RoleSaved, ToldRole } from "../seen.ts";
import { Brief, Name } from "../shapes.ts";
import { gridTool, type Held, scripted } from "./on-grid.ts";

const Which = opt(
	described(
		OwnPlace,
		"Which one is meant where the project and Global both have one of that name; left out: the project's.",
	),
);

export const roleTools = (held: Held): HarnessTool[] => [
	gridTool(held, {
		...scripted("roles"),
		description:
			"The roles there are, the nearest first: of the `project`, of one around it (`outer`), `global` ones for every project, and " +
			"`kurowire`'s, the defaults of every project that it comes with, as far as the person left them. Of two with one name only the nearer is there. Each with how its brief begins, who changed it last and " +
			"whether the person you work for may change it; with `role`, a name, you get that one's whole brief.",
		parameters: obj({ role: opt(Name) }),
		answers: arr(ToldRole),
		replay: "safe",
		run: ({ role }, { use, ctx }) => use.roles(role === undefined ? {} : { names: [role] }, ctx),
	}),
	gridTool(held, {
		...scripted("save_role"),
		description:
			"Saves a role: makes one, or changes the one of that name, of which what you leave out stays. When the person asks, and not by " +
			"yourself: it is offered to them and to every operator from then on, a global one in every project. You can do what the person " +
			"you work for may do in Pi. A new one is the project's. One of the defaults (`kurowire`) is changed for " +
			"every project; with `keep` it stays, and a role of that name is saved there and used instead. Agents that have the role keep the brief they have (`change_agent` gives one another). The person " +
			"sees in the Roles window that you changed it, and can put back what it was.",
		parameters: obj({
			role: described(Name, "The role's name now, or that of a new one."),
			of: Which,
			name: opt(described(Name, "Another name for it.")),
			brief: opt(described(Brief, "What it says: what such an agent does, and how it goes about it.")),
			operator: opt(described(bool(), "Whether agents with it may spawn others and arrange the grid.")),
			keep: opt(
				described(OwnPlace, "Where it is kept from then on: this `project` alone, or `global`, for every one."),
			),
			first: opt(
				described(
					bool(),
					"Whether new agents that a person spawns start with it, instead of the one marked so far where it is kept. Yours have the role you name.",
				),
			),
		}),
		answers: RoleSaved,
		run: (change, { use, ctx }) => use.saveRole(change, ctx),
	}),
	gridTool(held, {
		...scripted("delete_role"),
		description:
			"Deletes a role, a global one or a default for every project. When the person asks, and not by yourself. Agents that have it keep it. The person " +
			"can put it back for a while. Answers where the role comes from that counts by that name `instead`; empty: there is none.",
		parameters: obj({ role: Name, of: Which }),
		answers: obj({ instead: str() }),
		run: (which, { use, ctx }) => use.deleteRole(which, ctx),
	}),
];
