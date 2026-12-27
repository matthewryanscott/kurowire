// The themes there are, in the order people see them, after Pi's own look. A new one is a file here, named in this list.

import { deepField } from "./deep-field.ts";
import { flightPlan } from "./flight-plan.ts";
import { neon } from "./neon.ts";
import type { Theme } from "./theme.ts";

export const THEMES: readonly Theme[] = [neon, deepField, flightPlan];
