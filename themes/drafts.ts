// Themes in the making, which nobody is offered yet: the tests hold them to what they hold the others to. One that is
// ready moves to `list.ts`.

import { deepField, deepFieldDay } from "./deep-field.ts";
import { flightPlan } from "./flight-plan.ts";
import type { Theme } from "./theme.ts";

export const DRAFTS: readonly Theme[] = [deepField, deepFieldDay, flightPlan];
